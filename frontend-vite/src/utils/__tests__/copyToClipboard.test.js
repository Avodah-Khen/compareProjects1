import { afterEach, describe, expect, it, vi } from "vitest";
import { copyToClipboard } from "../copyToClipboard";

describe("copyToClipboard", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete document.execCommand;
    document.body.innerHTML = "";
  });

  it("uses the clipboard when the browser offers it", async () => {
    const writeText = vi.fn().mockResolvedValue();
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    await copyToClipboard("abc");
    expect(writeText).toHaveBeenCalledWith("abc");
  });

  it("on plain http copies from a field inside the open dialog, then cleans up", async () => {
    vi.stubGlobal("navigator", {});
    document.body.innerHTML = '<div role="dialog"><button>Copy</button></div>';
    const button = document.querySelector("button");
    button.focus();
    let copied;
    document.execCommand = vi.fn(() => {
      copied = document.querySelector('[role="dialog"] textarea').value;
      return true;
    });
    await copyToClipboard("abc");
    expect(copied).toBe("abc");
    expect(document.querySelector("textarea")).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it("rejects when the browser refuses", async () => {
    vi.stubGlobal("navigator", {});
    document.execCommand = () => false;
    await expect(copyToClipboard("abc")).rejects.toThrow();
    expect(document.querySelector("textarea")).toBeNull();
  });
});
