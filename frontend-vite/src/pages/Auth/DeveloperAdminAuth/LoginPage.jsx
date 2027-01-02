// LoginPage for Developers and Admin Staff
//frontend/src/pages/Auth/DeveloperAdminAuth/LoginPage.js
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
// Same card, fields and buttons as the customer login; LoginPage.css only adds to them
import '../CustomerAuth/authStyles/auth-form.css';
import '../CustomerAuth/authStyles/auth-layout.css';
import '../CustomerAuth/authStyles/auth-responsive.css';
import './LoginPage.css';
import AuthMarketingPanel from '../CustomerAuth/AuthMarketingPanel';
import API from '../../../api/api';
import { Eye, EyeOff } from 'lucide-react';
import DeveloperPopup from '../../../shared/Popups/DeveloperPopup';
import ForgotPasswordPopup from '../../../shared/Popups/ForgotPasswordPopup';
// import MascotGuide from '../../../components/DevDashboardPageComponents/Mascot/MascotGuide'
// import Seo from '../constants/Seo';
import toast from 'react-hot-toast';
import { USER_ROLES } from '../../../constants/roles';
import { developerLoginSchema, firstFormError } from '../../../utils/formSchemas';

 
// One id, so a repeated failure replaces its toast instead of stacking.
const showError = (message) => toast.error(message, { id: 'developer-login' });

const LoginPage = () => {
  const [formData, setFormData] = useState({ username: '', password: '' });
  // const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showForgotPasswordPopup, setShowForgotPasswordPopup] = useState(false);
  const [showDeveloperPopup, setShowDeveloperPopup] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // A Render cold start can hold the login request for ~50s: after 8s of
  // "Signing in…", say why.
  const [slowServer, setSlowServer] = useState(false);
  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(() => setSlowServer(true), 8000);
    return () => clearTimeout(timer);
  }, [loading]);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setSlowServer(false);

    const problem = firstFormError(developerLoginSchema, formData);
    if (problem) {
      showError(problem);
      setLoading(false);
      return;
    }

    try {
      const { data } = await API.post('/api/auth/login', formData, {
        headers: { 'Content-Type': 'application/json' },
        withCredentials: true, 
      });

        // Wipe the whole cache, not just current-user — otherwise switching
        // accounts without logging out first can leave a previous session's
        // cached data (e.g. my-properties, adminProperties) showing under the
        // new account until it happens to go stale on its own.
        queryClient.clear();
        navigate(data.user.role === USER_ROLES.ADMIN ? '/admin' : '/dashboard');
        toast.success(`Welcome back, ${data.user.displayName}!`, { icon: "person" });
      
        
    } catch (err) {
      const status = err.response?.status;
      const serverMsg = err.response?.data?.message;
      // Render answers 502/503/504 while the service restarts or deploys:
      // same situation as no response at all.
      const serverDown = !err.response || [502, 503, 504].includes(status);
      const msg =
      status === 403 ? 'Your account has been deactivated. Contact admin.' :
      status === 429 ? 'Too many attempts. Try again in 15 minutes.' :
      status === 401 ? 'Invalid username or password.' :
      serverDown      ? 'Server unreachable. It may be waking up — try again in 30 seconds.' :
      serverMsg       || 'Login failed. Please try again.';

      showError(msg);
    } finally {
          setLoading(false);
        }
      };

  return (
    <div className="cauth-page">
      {/* <Seo
       title="Login | CompareProjects"
       description="Customers can access your CompareProjects account to manage properties, track inquiries, and explore personalized property recommendations."
      /> */}

      <DeveloperPopup
        isOpen={showDeveloperPopup}
        onClose={() => setShowDeveloperPopup(false)}
      />

      <div className="cauth-shell">
        <AuthMarketingPanel isDeveloper />

        <main className="cauth-main">
          <div className="cauth-card">
            <h1 className="cauth-title">Developer sign in</h1>
            <p className="cauth-subtitle">Manage your projects and listings from your dashboard.</p>

            <form className="cauth-form" onSubmit={handleSubmit} noValidate>
              <div className="cauth-field">
                <label htmlFor="devlogin-username">Username</label>
                <input
                  id="devlogin-username"
                  type="text"
                  name="username"
                  className="cauth-input"
                  placeholder="Enter username"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={formData.username}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="cauth-field">
                <div className="cauth-label-row">
                  <label htmlFor="devlogin-password">Password</label>
                  <button
                    type="button"
                    className="cauth-textlink"
                    onClick={() => setShowForgotPasswordPopup(true)}
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="cauth-password">
                  <input
                    id="devlogin-password"
                    type={showPassword ? "text" : "password"}
                    name="password"
                    className="cauth-input"
                    placeholder="Enter password"
                    autoComplete="current-password"
                    value={formData.password}
                    onChange={handleChange}
                    required
                  />
                  <button
                    type="button"
                    className="cauth-show"
                    aria-label="Show password"
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword
                      ? <EyeOff size={18} aria-hidden="true" />
                      : <Eye size={18} aria-hidden="true" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="cauth-submit"
                disabled={loading}
              >
                {loading ? 'Signing in…' : 'Sign in'}
              </button>

              <div className="devlogin-notes">
                <div role="status">
                  {loading && slowServer && (
                    <p className="cauth-hint">
                      The server is waking up. This can take up to a minute.
                    </p>
                  )}
                </div>
                <p className="cauth-hint">
                  Too many wrong attempts will pause sign-in for 15 minutes.
                </p>
              </div>
            </form>

            <section className="devlogin-access" aria-labelledby="devlogin-access-title">
              <div>
                <h2 id="devlogin-access-title">Don&apos;t have an account?</h2>
                <p>We set it up after verifying your company and RERA registrations.</p>
              </div>
              <button
                type="button"
                className="devlogin-access-btn"
                onClick={() => setShowDeveloperPopup(true)}
              >
                Request access
              </button>
            </section>

            <p className="cauth-switch">
              Not a developer?{" "}
              <Link to="/customer-login" className="devlogin-link">Owner sign in</Link>
              {" or "}
              <Link to="/agent-login" className="devlogin-link">Agent sign in</Link>
            </p>
          </div>
        </main>
      </div>

      <ForgotPasswordPopup
        isOpen={showForgotPasswordPopup}
        onClose={() => setShowForgotPasswordPopup(false)}
      />

      {/* <MascotGuide
              steps={[
                "Welcome Developer!.",
                "If want to join our community please contact us",
              ]}
            />   */}

    </div>
  );
};

export default LoginPage;

