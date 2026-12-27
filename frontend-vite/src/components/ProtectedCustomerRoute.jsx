// components/ProtectedCustomerRoute.jsx
 
import { useContext } from "react";
import { Navigate } from "react-router-dom";
import { AuthContext } from "../contexts/AuthContext";
import LoadingSpinner from "../shared/LoadingSpinners/LoadingSpinner";

const ProtectedCustomerRoute = ({ children }) => {
  const { currentUser, loading, syncingProfile, profileError } = useContext(AuthContext);

  // loading = the first login check isn't over: the server may still be waking up.
  if (loading) return <LoadingSpinner />;

  // syncingProfile = Firebase confirmed a user exists, but we're still
  // fetching their MongoDB profile. Show a spinner instead of redirecting.
  // WITHOUT this check, navigate("/customer-profile") after login would hit
  // this route while currentUser is still null → redirect back to login.
  if (syncingProfile) return <LoadingSpinner />;

  // Firebase says they're signed in but our server couldn't return the profile
  // (cold start, network). Redirecting to login would be wrong, they ARE signed
  // in. Let the page show its "Try again" / "Log out" screen instead.
  if (!currentUser && profileError) return children;

  // Profile fetch done. If we have a user, show the page. If not, redirect.
  return currentUser ? children : <Navigate to="/customer-login" replace />;
};

export default ProtectedCustomerRoute;