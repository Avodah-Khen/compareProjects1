// Finds the visitor's address: browser permission -> position -> our backend
// (OpenStreetMap Nominatim, the same service the mobile app uses) -> city.
import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import API from "../../../api/api";
import { useCity } from "../../../contexts/CityContext";
import { matchCity } from "../../../utils/matchCity";

const ASKED_KEY = "locationAsked";
const CITY_CHOSEN_KEY = "cityChosenByHand";
const REFRESH_EVERY_MS = 10 * 60 * 1000; // same as the app

const GOOD_FIX_M = 40; // same as the app
const SHARPEN_MS = 6000;
const NO_ANSWER_MS = 8000; // some browsers show their question only as a small icon
const ROUGH_FIX_M = 2000; // beyond this the area name would be a guess

// The first reading is often a rough one and sharpens over a few seconds, so
// watch and keep the best. The wait starts at the first reading: before that
// the visitor may still be answering the browser's question.
const getPosition = (onFirstReading) =>
  new Promise((resolve, reject) => {
    let best = null;
    let timer;
    const finish = () => {
      clearTimeout(timer);
      navigator.geolocation.clearWatch(watch);
      if (best) resolve(best);
    };
    const watch = navigator.geolocation.watchPosition(
      (position) => {
        if (!best) {
          timer = setTimeout(finish, SHARPEN_MS);
          onFirstReading();
        }
        if (!best || position.coords.accuracy < best.coords.accuracy) best = position;
        if (best.coords.accuracy <= GOOD_FIX_M) finish();
      },
      (error) => {
        if (best) return; // keep the reading we have
        finish();
        reject(error);
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 0 }
    );
  });

// GeolocationPositionError.code
const DENIED = 1;
const NO_POSITION = 2;
const TIMED_OUT = 3;

// The city of the internet connection, from the service the app falls back to.
// City only: this position can be many km off, too far for "nearest first".
const cityFromConnection = async () => {
  try {
    const res = await fetch("https://ipwho.is/?fields=success,city,region", { signal: AbortSignal.timeout(6000) });
    const { city, region } = await res.json();
    return matchCity([city, region].filter(Boolean));
  } catch {
    return null;
  }
};

// "granted" | "denied" | "prompt" (also when the browser can't tell)
const permissionState = async () => {
  try {
    return (await navigator.permissions.query({ name: "geolocation" })).state;
  } catch {
    return "prompt";
  }
};

// The browser's question comes up by itself once per visit (browser tab)
const alreadyAsked = () => {
  try {
    const asked = sessionStorage.getItem(ASKED_KEY) !== null;
    sessionStorage.setItem(ASKED_KEY, "1");
    return asked;
  } catch {
    return true; // can't remember the answer, so don't ask on every page
  }
};

// A city chosen by hand stays until the visitor asks for the current location
export const rememberCityChosen = (chosen) => {
  try {
    if (chosen) localStorage.setItem(CITY_CHOSEN_KEY, "1");
    else localStorage.removeItem(CITY_CHOSEN_KEY);
  } catch {
    // ignore: only decides whether the next visit detects by itself
  }
};
const cityChosen = () => {
  try {
    return localStorage.getItem(CITY_CHOSEN_KEY) !== null;
  } catch {
    return false;
  }
};

/**
 * `onCity(city)` applies the detected city. `autoStart`: once location is allowed,
 * detect it on every visit without a click; before that, bring up the browser's own
 * question once per visit. `prompt` is what to show under the nav bar's location when that
 * didn't work: null or { mode, focus }. mode "ask": the browser can still ask; "blocked": it
 * refuses. focus: it answers a click. `onBlocked` runs before that one shows.
 */
export function useDetectLocation({ onCity, autoStart, onBlocked }) {
  const { city: currentCity, place, setPlace } = useCity();
  const [detecting, setDetecting] = useState(false);
  const [prompt, setPrompt] = useState(null);
  const closePrompt = useCallback(() => setPrompt(null), []);
  const run = useRef(0);
  const started = useRef(false);

  // Drops an answer that is still on its way, e.g. after picking a city by hand
  const cancel = useCallback(() => {
    run.current += 1;
    setDetecting(false);
    setPrompt(null);
  }, []);

  const detect = useCallback(async ({ quiet = false, asking = false } = {}) => {
    const fail = (message) => { if (!quiet) toast.error(message, { id: "location" }); };
    setPrompt(null);
    if (!navigator.geolocation || !window.isSecureContext) {
      fail("Location isn't available on this page. Please choose a city.");
      return;
    }
    const id = ++run.current;
    // The visitor may ignore the browser's question: no "Locating…" until they allow it
    setDetecting(!asking);
    const noAnswer = asking && !place
      ? setTimeout(() => { if (id === run.current) setPrompt({ mode: "ask" }); }, NO_ANSWER_MS)
      : undefined;
    try {
      const { coords } = await getPosition(() => {
        clearTimeout(noAnswer);
        if (id !== run.current) return;
        setPrompt(null);
        setDetecting(true);
      });
      // ~10 m for the name: rounding more names the wrong area near a border
      const { data } = await API.get("/api/geocode/reverse", {
        params: { lat: coords.latitude.toFixed(4), lon: coords.longitude.toFixed(4) },
      });
      if (id !== run.current) return;

      const city = matchCity(data.areas);
      if (!city) {
        fail(`We don't have listings near ${data.title || "you"} yet. Please choose a city.`);
        return;
      }
      const accuracy = Math.round(coords.accuracy);
      if (accuracy > ROUGH_FIX_M) {
        if (quiet && place) return; // the address we have is better
        rememberCityChosen(false);
        setPlace(null);
        onCity(city);
        if (!quiet || city !== currentCity) toast(`Your device shared only a rough location (within ${Math.round(accuracy / 1000)} km). Showing ${city}.`, { id: "location" });
        return;
      }
      rememberCityChosen(false);
      setPlace({ title: data.title || city, road: data.road, city, near: `${coords.latitude.toFixed(3)},${coords.longitude.toFixed(3)}`, at: Date.now() });
      onCity(city);
    } catch (error) {
      clearTimeout(noAnswer);
      if (id !== run.current) return;
      if (quiet && place) return;
      if (error?.code === DENIED) {
        if (!quiet) {
          onBlocked();
          setPrompt({ mode: "blocked", focus: true });
          return;
        }
        // Closing the browser's question also counts as "denied", but it can ask again
        const state = await permissionState();
        if (id === run.current) setPrompt({ mode: state === "prompt" ? "ask" : "blocked" });
        return;
      }
      // Allowed, but the device has no position (e.g. Windows location service off)
      if (error?.code === NO_POSITION || error?.code === TIMED_OUT) {
        const city = await cityFromConnection();
        if (id !== run.current) return;
        if (city) {
          rememberCityChosen(false);
          setPlace(null);
          onCity(city);
          if (!quiet || city !== currentCity) toast(`Your device didn't share an exact location. Showing ${city}, based on your internet connection.`, { id: "location" });
          return;
        }
      }
      fail("Couldn't find your location. Please try again or choose a city.");
    } finally {
      if (id === run.current) setDetecting(false);
    }
  }, [onCity, onBlocked, currentCity, place, setPlace]);

  useEffect(() => {
    if (!autoStart || started.current || !navigator.geolocation || !window.isSecureContext) return;
    started.current = true;
    if (place?.picked || cityChosen() || (place && Date.now() - place.at < REFRESH_EVERY_MS)) return;
    const id = run.current;
    permissionState().then((state) => {
      if (id !== run.current) return; // the visitor already chose something
      if (state === "granted") detect({ quiet: true });
      // `place`: allowed before, but only for that visit ("Allow this time")
      else if (state === "prompt" && (place || !alreadyAsked())) detect({ quiet: true, asking: true });
      else if (state === "denied" && !place && !alreadyAsked()) setPrompt({ mode: "blocked" });
    });
  }, [autoStart]); // eslint-disable-line react-hooks/exhaustive-deps -- once per page load, on the first Home view

  // Blocked, then changed in the browser's settings: carry on without another click
  const blocked = prompt?.mode === "blocked";
  useEffect(() => {
    if (!blocked) return;
    let status;
    let stopped = false;
    const onChange = () => {
      if (status.state === "granted") detect();
      else if (status.state === "prompt") setPrompt({ mode: "ask" });
    };
    navigator.permissions?.query({ name: "geolocation" }).then((found) => {
      if (stopped) return;
      status = found;
      status.addEventListener?.("change", onChange);
    }, () => {}); // the drawer's button still works
    return () => {
      stopped = true;
      status?.removeEventListener?.("change", onChange);
    };
  }, [blocked, detect]);

  return { detect, detecting, cancel, prompt, closePrompt };
}
