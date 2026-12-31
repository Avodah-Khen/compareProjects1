import { useContext } from "react";
import { AuthContext } from "../contexts/AuthContext";

// Where "My shortlist" opens: the profile tab, or the visitor's own page when
// nobody is logged in. A profile that is still loading counts as logged in.
export default function useShortlistPath() {
  const { currentUser, loading, syncingProfile, profileError } = useContext(AuthContext) ?? {};
  return currentUser || loading || syncingProfile || profileError ? "/customer-profile?tab=shortlist" : "/shortlist";
}
