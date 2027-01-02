// "Danger Zone" in Settings > Security: a customer deletes their own account.
import { useContext, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { EmailAuthProvider, reauthenticateWithCredential } from "firebase/auth";
import { AuthContext } from "../../../../contexts/AuthContext";
import { CustomerAuth } from "../../../../config/firebase";
import API from "../../../../api/api";
import toastError from "../../../../utils/toastError";

export default function DeleteAccount({ passwordErrors }) {
  const { logout } = useContext(AuthContext);
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [deleting, setDeleting] = useState(false);
  const user = CustomerAuth.currentUser;

  const cancel = () => {
    setOpen(false);
    setPassword("");
  };

  // The password makes this a fresh sign-in, which the server insists on.
  const handleDelete = async (e) => {
    e.preventDefault();
    if (!password) {
      toast.error("Enter your current password.");
      return;
    }
    setDeleting(true);
    try {
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
      await API.delete("/api/customers/me");
    } catch (err) {
      const { code, message } = err.response?.data ?? {};
      if (code === "RECENT_LOGIN_REQUIRED") toast.error(message);
      else if (err.code?.startsWith("auth/")) toast.error(passwordErrors[err.code] || "Couldn't check your password. Please try again.");
      else toastError(err, "Couldn't delete your account. Please try again.");
      setDeleting(false);
      return;
    }
    toast.success("Your account was deleted", { icon: "trash" });
    navigate("/");
    logout().catch(() => {}); // the account is gone either way
  };

  return (
    <div className="settings-section danger-zone">
      <h4 className="danger-title">Danger Zone</h4>
      <p>
        Permanently delete your account, your profile, your shortlist and every listing you posted. This can&apos;t be undone.
        Enquiries already sent stay with our team. Contact us to have those deleted too.
      </p>
      {!user?.email ? (
        <p>You sign in with your mobile number, so delete your account in our app, under Settings.</p>
      ) : !open ? (
        <button type="button" className="btn-danger" onClick={() => setOpen(true)}>Delete My Account</button>
      ) : (
        <form onSubmit={handleDelete} noValidate>
          <div className="form-row form-col">
            <div className="form-field">
              <label htmlFor="delete-account-password">Enter your password to confirm</label>
              <input
                id="delete-account-password"
                type="password"
                autoComplete="current-password"
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
          </div>
          <div className="settings-actions">
            <button type="button" className="btn-secondary" onClick={cancel} disabled={deleting}>Cancel</button>
            <button type="submit" className="btn-danger" disabled={deleting}>{deleting ? "Deleting…" : "Delete For Good"}</button>
          </div>
        </form>
      )}
    </div>
  );
}
