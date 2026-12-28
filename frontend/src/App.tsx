import { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QrCode } from 'lucide-react';
import { Layout } from './components/Layout';
import { OverviewPage } from './pages/OverviewPage';
import { HiveHealthPage } from './pages/HiveHealthPage';
import { LabAndTradePage } from './pages/LabAndTradePage';
import { LineagePage } from './pages/LineagePage';
import { FraudWatchdogPage } from './pages/FraudWatchdogPage';
import { PlaceholderPage } from './pages/PlaceholderPage';

export function App() {
  const [ledgerSynced, setLedgerSynced] = useState<boolean | null>(true);

  return (
    <BrowserRouter>
      <Layout ledgerSynced={ledgerSynced}>
        <Routes>
          <Route
            path="/"
            element={<OverviewPage onLedgerStatusChange={setLedgerSynced} />}
          />
          <Route path="/hive-health" element={<HiveHealthPage />} />
          <Route path="/quality-trade" element={<LabAndTradePage />} />
          <Route path="/lineage" element={<LineagePage />} />
          <Route path="/fraud" element={<FraudWatchdogPage />} />
          <Route
            path="/passport"
            element={
              <PlaceholderPage
                title="Consumer Honey Passport"
                phase="Phase 5"
                icon={QrCode}
                description="Public QR verification portal showcasing jar provenance, upstream apiaries, lab purity certificates, and SHA-256 ledger proof."
              />
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}

export default App;
