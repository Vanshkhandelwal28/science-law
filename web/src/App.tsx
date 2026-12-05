import { Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { RequireAuth, RequireRole } from './components/Guards'
import { Alert } from './components/ui'
import { useI18n } from './lib/i18n'

// Pages are imported eagerly. The whole bundle is small enough that a "loading
// chunk" spinner would cost more confusion than it saves; if this grows past
// ~500 kB, switch the heavy tools to React.lazy.
import Landing from './pages/Landing'
import Login from './pages/Login'
import StateSelect from './pages/StateSelect'
import Dashboard from './pages/Dashboard'
import ServiceFinder from './pages/ServiceFinder'
import ServiceDetail from './pages/ServiceDetail'
import SchemeFinder from './pages/SchemeFinder'
import Assistant from './pages/Assistant'
import Documents from './pages/Documents'
import DocumentDetailPage from './pages/DocumentDetail'
import Vendors from './pages/Vendors'
import Verify from './pages/Verify'
import CyberShield from './pages/CyberShield'
import WebsiteChecker from './pages/WebsiteChecker'
import ImageCheck from './pages/ImageCheck'
import MalwareScan from './pages/MalwareScan'
import DocTrace from './pages/DocTrace'
import Integrity from './pages/Integrity'
import MisuseReport from './pages/MisuseReport'
import Vault from './pages/Vault'
import Tracker from './pages/Tracker'
import VoiceAssistant from './pages/VoiceAssistant'
import Admin from './pages/Admin'
import NotaryPanel from './pages/NotaryPanel'
import VendorPanel from './pages/VendorPanel'

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Landing />} />
        <Route path="login" element={<Login />} />
        <Route path="state" element={<StateSelect />} />

        <Route
          path="dashboard"
          element={
            <RequireAuth>
              <Dashboard />
            </RequireAuth>
          }
        />
        <Route path="services" element={<ServiceFinder />} />
        <Route path="services/:slug" element={<ServiceDetail />} />
        <Route path="schemes" element={<SchemeFinder />} />
        <Route path="assistant" element={<Assistant />} />
        <Route
          path="documents"
          element={
            <RequireAuth>
              <Documents />
            </RequireAuth>
          }
        />
        <Route
          path="documents/:id"
          element={
            <RequireAuth>
              <DocumentDetailPage />
            </RequireAuth>
          }
        />
        <Route path="vendors" element={<Vendors />} />
        <Route path="verify" element={<Verify />} />
        <Route path="cybershield" element={<CyberShield />} />
        <Route path="website-checker" element={<WebsiteChecker />} />
        <Route path="image-check" element={<ImageCheck />} />
        <Route path="malware" element={<MalwareScan />} />
        <Route
          path="doctrace"
          element={
            <RequireAuth>
              <DocTrace />
            </RequireAuth>
          }
        />
        <Route path="integrity" element={<Integrity />} />
        <Route
          path="misuse-report"
          element={
            <RequireAuth>
              <MisuseReport />
            </RequireAuth>
          }
        />
        <Route
          path="vault"
          element={
            <RequireAuth>
              <Vault />
            </RequireAuth>
          }
        />
        <Route
          path="tracker"
          element={
            <RequireAuth>
              <Tracker />
            </RequireAuth>
          }
        />
        <Route path="voice" element={<VoiceAssistant />} />
        <Route
          path="admin"
          element={
            <RequireRole roles={['admin']}>
              <Admin />
            </RequireRole>
          }
        />
        <Route
          path="notary"
          element={
            <RequireRole roles={['notary', 'admin']}>
              <NotaryPanel />
            </RequireRole>
          }
        />
        <Route
          path="vendor"
          element={
            <RequireRole roles={['vendor', 'admin']}>
              <VendorPanel />
            </RequireRole>
          }
        />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}

function NotFound() {
  const { pick } = useI18n()
  return (
    <Alert tone="neutral" title={pick('Page not found', 'पेज नहीं मिला')}>
      <p>
        {pick(
          'That address does not exist in this application. Use the menu to find the tool you need.',
          'यह पता इस एप्लिकेशन में नहीं है। जो टूल चाहिए उसे मेन्यू से खोलें।',
        )}
      </p>
    </Alert>
  )
}
