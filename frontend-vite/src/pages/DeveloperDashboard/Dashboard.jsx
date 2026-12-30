// Developer Dashboard
import { useEffect, useState, useCallback } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import './Dashboard.css';
import SellPropertyForm from '../../features/developer-dashboard/property-form/SellPropertyForm';
import DeveloperSupport from "../../features/developer-dashboard/components/DeveloperSupport/DeveloperSupport";
import HeroSkyline from '../Home/HomePageComponents/HeroSkyline';
import DashboardNav from '../../features/developer-dashboard/components/DashboardNav/DashboardNav';
import API from '../../api/api';
import ListingsGrid from '../../features/listings/components/ListingsGrid';
import EmptyListings from '../../features/listings/components/EmptyListings';

import toast from 'react-hot-toast';
import { DEVELOPER_LISTING_ENDPOINTS } from '../../features/listings/hooks/useMyListings';
import useListingsWorkspace from '../../features/listings/hooks/useListingsWorkspace';
import { LISTED_BY, LISTING_STATUS } from '../../constants/roles';
import { clearListingDrafts } from '../../features/listings/draftStorage';
import { DEVELOPER_DEVICES, unlinkPush } from '../../shared/push/push';

const Dashboard = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // ?tab=properties (a notification's link, the header menu) opens the listings and
  // ?tab=new the form, also when the dashboard is already open
  const [searchParams] = useSearchParams();
  const linkedTab = { properties: 'properties', new: 'sell' }[searchParams.get('tab')];
  const [activeTab, setActiveTab] = useState(linkedTab ?? 'sell');
  const { key: visitKey } = useLocation();
  const [seenVisit, setSeenVisit] = useState(visitKey);
  if (visitKey !== seenVisit) {
    setSeenVisit(visitKey);
    if (linkedTab) setActiveTab(linkedTab);
  }

  // Stable, so the form isn't handed a new function on every dashboard render
  const showForm = useCallback(() => setActiveTab('sell'), []);
  const showListings = useCallback(() => setActiveTab('properties'), []);

  // Another tab starts at its top, not where the last one was scrolled to
  useEffect(() => { window.scrollTo(0, 0); }, [activeTab]);

  // Logout
  const handleLogout = useCallback(async () => {
    try {
      await API.post('/api/auth/logout');
      toast.success('Logged out successfully');
    } catch (err) {
      console.error('Logout failed:', err);
      toast.error("Couldn't log you out. Please try again.");
    } finally {
      // Unfinished listings stay on this browser until now; don't leave them for
      // the next person on a shared computer
      clearListingDrafts();
      queryClient.clear();
      unlinkPush(DEVELOPER_DEVICES); // no more alerts for this account here
      navigate('/login');
    }
  }, [navigate, queryClient]);

  // Fetch Current User (a 401 is handled by api.js's interceptor + the redirect below)
  const { data: user, isLoading: userLoading } = useQuery({
    queryKey: ['current-user'],
    queryFn: async () => {
      const res = await API.get('/api/auth/me');
      return res.data.user;
    },
    // A 401 means "not logged in": retrying only repeats api.js's session-expired
    // toast. Network blips still get two retries so they don't look like a logout.
    retry: (failureCount, error) => error?.response?.status !== 401 && failureCount < 2,
  });

  useEffect(() => {
    if (!userLoading && !user) navigate('/login');
  }, [user, userLoading, navigate]);

  // Listings, the form's values and add/update/delete are shared with the
  // customer dashboards (useListingsWorkspace); this page only owns its tabs.
  const {
    properties, isLoading, isError,
    formData, editingId, editingStatus, editingLocked, isAdding, isUpdating,
    handleSubmit, handleEdit, handleStartNew, handleCancelEdit, handleDelete,
  } = useListingsWorkspace({
    endpoints: DEVELOPER_LISTING_ENDPOINTS,
    role: LISTED_BY.DEVELOPER,
    onSaved: showListings,
    onEdit: showForm,
  });

  // "New listing": a fresh form, not the listing that was being edited
  const startNew = useCallback(() => {
    handleStartNew();
    showForm();
  }, [handleStartNew, showForm]);

  const countOf = (status) => properties.filter((p) => p.status === status).length;
  const counts = properties.length
    ? [["Total", properties.length], ["Live", countOf(LISTING_STATUS.APPROVED)], ["Pending", countOf(LISTING_STATUS.PENDING)]]
    : [];

  return (
    <div className="dashboard-shell">
      <DashboardNav
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onNewListing={startNew}
        user={user}
        handleLogout={handleLogout}
      />

      <main className="dashboard-main">

        {activeTab === 'sell' && (
          <SellPropertyForm
            role={LISTED_BY.DEVELOPER}
            formData={formData}
            editingId={editingId}
            editingStatus={editingStatus}
            editingLocked={editingLocked}
            isAdding={isAdding}
            isUpdating={isUpdating}
            draftOwner={user?.username}
            onSubmit={handleSubmit}
            handleCancelEdit={handleCancelEdit}
            onShowListings={showListings}
          />
        )}

        {activeTab === 'properties' && (
          <div className="dashboard-tab-content">
            <header className="dashboard-hero skyline-on-navy">
              <div className="dashboard-hero__text">
                <h1 className="dashboard-hero__title">Listings</h1>
                <p className="dashboard-hero__sub">{user?.displayName}</p>
              </div>
              {counts.length > 0 && (
                <dl className="dashboard-counts">
                  {counts.map(([label, value]) => (
                    <div key={label} className="dashboard-count">
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              )}
              <HeroSkyline />
            </header>
            <ListingsGrid
              listings={properties}
              isLoading={isLoading}
              isError={isError}
              onEdit={handleEdit}
              onDelete={handleDelete}
              empty={
                <EmptyListings
                  title="No listings yet"
                  text="Add your first property and we'll review it."
                  actionLabel="New listing"
                  onAction={startNew}
                />
              }
            />
          </div>
        )}

        {activeTab === 'support' && <DeveloperSupport />}

      </main>
    </div>
  );
};

export default Dashboard;