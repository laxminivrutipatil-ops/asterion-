import { useState } from 'react';
import { Siren } from 'lucide-react';
import { CitizenActionButtons } from './CitizenActionButtons';
import { CitizenEmergencyMap } from './CitizenEmergencyMap';
import { CitizenHeader } from './CitizenHeader';
import { CitizenNavigationDrawer } from './CitizenNavigationDrawer';
import { CitizenReportHazardView } from './CitizenReportHazardView';
import { CitizenShelterView } from './CitizenShelterView';
import { CitizenStatusView } from './CitizenStatusView';
import { SOSConfirmationModal } from './SOSConfirmationModal';
import { useCitizenLocation } from '../hooks/useCitizenLocation';
import { useCitizenPortalStore } from '../hooks/useCitizenPortalStore';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import type { CitizenNavTab, SOSUrgency } from '../types/citizen';

interface CitizenHomePageProps {
  onOpenAdmin: () => void;
  onOpenRescue: () => void;
}

export function CitizenHomePage({
  onOpenAdmin,
  onOpenRescue,
}: CitizenHomePageProps) {
  const [activeTab, setActiveTab] = useState<CitizenNavTab>('map');
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isSOSModalOpen, setIsSOSModalOpen] = useState(false);
  const [mapFocusTrigger, setMapFocusTrigger] = useState(0);

  const isOnline = useOnlineStatus();
  const { location, retryGps } = useCitizenLocation();
  const store = useCitizenPortalStore(location, isOnline);

  const handleOpenSOSModal = () => {
    setIsSOSModalOpen(true);
  };

  const handleCancelSOSModal = () => {
    setIsSOSModalOpen(false);
  };

  const handleConfirmSOS = (data: {
    citizenName?: string;
    urgency: SOSUrgency;
    peopleCount: number;
    note: string;
  }) => {
    store.submitSOSRequest(data);
    setIsSOSModalOpen(false);
    setActiveTab('status');
  };

  const handleSelectSafeRouteFromShelter = (shelterId: string) => {
    store.setSelectedShelterId(shelterId);
    setActiveTab('map');
    setMapFocusTrigger((n) => n + 1);
  };

  return (
    <div className="h-[100dvh] w-full flex flex-col bg-[#F8FAFC] overflow-hidden">
      {/* Compact Header with Hamburger, Logo/Name, GPS Status, Connectivity Status */}
      <CitizenHeader
        onOpenMenu={() => setIsDrawerOpen(true)}
        location={location}
        isOnline={isOnline}
        onRetryGps={retryGps}
      />

      {/* Left-Side Hamburger Navigation Drawer (Closed by Default) */}
      <CitizenNavigationDrawer
        isOpen={isDrawerOpen}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onClose={() => setIsDrawerOpen(false)}
        hasActiveSOS={Boolean(store.activeSOS)}
        citizenReportCount={store.citizenHazards.length}
        emergencyContacts={store.emergencyContacts}
        onOpenAdmin={onOpenAdmin}
        onOpenRescue={onOpenRescue}
      />

      {/* Main Content Area by Active Navigation Item */}
      {activeTab === 'map' && (
        <>
          {/* Two Primary Command Buttons directly below Header (SOS is exclusively at bottom-right) */}
          <CitizenActionButtons
            onFindShelter={() => setActiveTab('shelter')}
            onReportHazard={() => setActiveTab('report')}
          />

          {/* Large Interactive Leaflet Crisis Map with Bottom-Right SOS Button */}
          <div className="relative flex-1 flex flex-col min-h-0">
            <CitizenEmergencyMap
              location={location}
              isOnline={isOnline}
              shelters={store.shelters}
              safeZones={store.safeZones}
              hazards={store.allHazards}
              roadNetwork={store.roadNetwork}
              activeRoute={store.activeRoute}
              selectedShelterId={store.selectedShelterId}
              onSelectShelterForRoute={store.setSelectedShelterId}
              onRetryGps={retryGps}
              focusTrigger={mapFocusTrigger}
            />

            {/* Bottom-Right Emergency Dispatch SOS Button */}
            <button
              type="button"
              onClick={handleOpenSOSModal}
              aria-label={
                store.activeSOS
                  ? 'SOS active — send new emergency SOS alert'
                  : 'Request Emergency SOS'
              }
              className="absolute bottom-7 right-3.5 sm:bottom-8 sm:right-5 z-[550] h-14 sm:h-[58px] px-4 sm:px-5 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] active:scale-[0.98] text-white border-2 border-white ring-1 ring-slate-900/25 shadow-[0_8px_24px_rgba(15,23,42,0.35)] flex items-center justify-center gap-2 transition-all focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0B1F3A] cursor-pointer"
            >
              <Siren className="w-5 h-5 sm:w-5 sm:h-5 shrink-0" aria-hidden="true" />
              <span className="font-display font-bold text-xs sm:text-sm tracking-wider leading-none">
                {store.activeSOS ? 'SOS ACTIVE' : 'SOS'}
              </span>
            </button>
          </div>
        </>
      )}

      {activeTab === 'shelter' && (
        <CitizenShelterView
          shelters={store.shelters}
          location={location}
          hazards={store.allHazards}
          sectorAnchor={store.sectorAnchor}
          selectedShelterId={store.selectedShelterId}
          onSelectSafeRoute={handleSelectSafeRouteFromShelter}
          onBackToMap={() => setActiveTab('map')}
        />
      )}

      {activeTab === 'report' && (
        <CitizenReportHazardView
          location={location}
          onSubmitReport={(input) => {
            store.submitHazardReport(input);
            setMapFocusTrigger((n) => n + 1);
          }}
          onBackToMap={() => setActiveTab('map')}
          onViewMyStatus={() => setActiveTab('status')}
        />
      )}

      {activeTab === 'status' && (
        <CitizenStatusView
          location={location}
          activeSOS={store.activeSOS}
          sosHistory={store.sosRequests}
          citizenHazards={store.citizenHazards}
          onTriggerSOS={handleOpenSOSModal}
          onUpdateSOSStatus={store.updateSOSStatus}
          onReportHazard={() => setActiveTab('report')}
          onBackToMap={() => setActiveTab('map')}
        />
      )}

      {/* SOS Confirmation Modal (prevents accidental activation) */}
      <SOSConfirmationModal
        isOpen={isSOSModalOpen}
        location={location}
        onConfirm={handleConfirmSOS}
        onCancel={handleCancelSOSModal}
      />
    </div>
  );
}
