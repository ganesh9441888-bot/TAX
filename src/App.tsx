import { AppProvider, useApp } from './context/AppContext.tsx';
import { Layout } from './components/Layout.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { CalculatorPage } from './pages/CalculatorPage.tsx';
import { ComparisonPage } from './pages/ComparisonPage.tsx';
import { OptimizationPage } from './pages/OptimizationPage.tsx';
import { AssistantPage } from './pages/AssistantPage.tsx';
import { ReportsPage } from './pages/ReportsPage.tsx';
import { ProfilePage } from './pages/ProfilePage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';

function ActivePage() {
  const { page } = useApp();
  switch (page) {
    case 'home':
      return <HomePage />;
    case 'dashboard':
      return <DashboardPage />;
    case 'calculator':
      return <CalculatorPage />;
    case 'comparison':
      return <ComparisonPage />;
    case 'optimization':
      return <OptimizationPage />;
    case 'assistant':
      return <AssistantPage />;
    case 'reports':
      return <ReportsPage />;
    case 'profile':
      return <ProfilePage />;
    case 'settings':
      return <SettingsPage />;
    default:
      return <HomePage />;
  }
}

export default function App() {
  return (
    <AppProvider>
      <Layout>
        <ActivePage />
      </Layout>
      <AuthModal />
    </AppProvider>
  );
}
