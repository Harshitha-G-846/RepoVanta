import React, { useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider } from './contexts/ThemeContext';
import { AssistantChatProvider } from './contexts/AssistantChatContext';
import { AppLayout } from './layouts/AppLayout';
import { DashboardPage } from './pages/DashboardPage';
import { RepositoriesPage } from './pages/RepositoriesPage';
import { CodeExplorerPage } from './pages/CodeExplorerPage';
import { AssistantPage } from './pages/AssistantPage';
import { CodeQualityPage } from './pages/CodeQualityPage';
import { SecurityPage } from './pages/SecurityPage';
import { GitInsightsPage } from './pages/GitInsightsPage';
import { LearningDashboardPage } from './pages/LearningDashboardPage';
import { LessonDetailPage } from './pages/LessonDetailPage';
import { SettingsPage } from './pages/SettingsPage';
import { PythonWorkspacePage } from './pages/PythonWorkspacePage';
import { LandingPage } from './pages/LandingPage';
import { AuthPlaceholderPage } from './pages/AuthPlaceholderPage';

export function App() {
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const triggerRefresh = () => {
    setRefreshTrigger((prev) => prev + 1);
  };

  return (
    <ThemeProvider>
      <AssistantChatProvider refreshTrigger={refreshTrigger}>
        <BrowserRouter>
          <Routes>
            {/* Public Landing & Future Auth Placeholder Routes (No App Sidebar or Floating AI) */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<AuthPlaceholderPage mode="login" />} />
            <Route path="/register" element={<AuthPlaceholderPage mode="register" />} />

            {/* Authenticated RepoVanta Workspace Application */}
            <Route 
              element={
                <AppLayout 
                  refreshTrigger={refreshTrigger} 
                  triggerRefresh={triggerRefresh} 
                />
              }
            >
              <Route 
                path="/dashboard" 
                element={
                  <DashboardPage 
                    onOpenImport={() => {
                      // Global modal trigger via layout
                      const btn = document.querySelector('aside button');
                      if (btn instanceof HTMLButtonElement) btn.click();
                    }} 
                    refreshTrigger={refreshTrigger} 
                  />
                } 
              />
              <Route 
                path="/repositories" 
                element={
                  <RepositoriesPage 
                    onOpenImport={() => {
                      const btn = document.querySelector('aside button');
                      if (btn instanceof HTMLButtonElement) btn.click();
                    }} 
                    refreshTrigger={refreshTrigger} 
                  />
                } 
              />
              <Route path="/explorer" element={<CodeExplorerPage />} />
              <Route path="/explorer/:repoId" element={<CodeExplorerPage />} />
              <Route path="/assistant" element={<AssistantPage />} />
              <Route path="/quality" element={<CodeQualityPage />} />
              <Route path="/security" element={<SecurityPage />} />
              <Route path="/git-insights" element={<GitInsightsPage />} />
              <Route path="/learning" element={<LearningDashboardPage />} />
              <Route path="/learning/:pathId/lesson/:lessonId" element={<LessonDetailPage />} />
              <Route path="/workspace/python" element={<PythonWorkspacePage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AssistantChatProvider>
    </ThemeProvider>
  );
}

export default App;
