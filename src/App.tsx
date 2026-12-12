/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { CitizenHomePage } from './components/CitizenHomePage';
import { AdminPortal } from './components/admin/AdminPortal';
import { RescuePortal } from './components/rescue/RescuePortal';

type PortalRoute = 'citizen' | 'admin' | 'rescue';

function resolveRoute(): PortalRoute {
  if (typeof window === 'undefined') return 'citizen';
  const path = window.location.pathname;
  if (path.startsWith('/admin')) return 'admin';
  if (path.startsWith('/rescue')) return 'rescue';
  return 'citizen';
}

export default function App() {
  const [route, setRoute] = useState<PortalRoute>(resolveRoute);

  useEffect(() => {
    const handlePopState = () => {
      setRoute(resolveRoute());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateTo = (path: '/' | '/admin' | '/rescue') => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setRoute(
      path === '/admin' ? 'admin' : path === '/rescue' ? 'rescue' : 'citizen'
    );
  };

  if (route === 'admin') {
    return (
      <AdminPortal
        onReturnToCitizen={() => navigateTo('/')}
        onOpenRescue={() => navigateTo('/rescue')}
      />
    );
  }

  if (route === 'rescue') {
    return (
      <RescuePortal
        onReturnToCitizen={() => navigateTo('/')}
        onOpenAdmin={() => navigateTo('/admin')}
      />
    );
  }

  return (
    <CitizenHomePage
      onOpenAdmin={() => navigateTo('/admin')}
      onOpenRescue={() => navigateTo('/rescue')}
    />
  );
}
