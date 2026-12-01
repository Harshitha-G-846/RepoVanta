import React, { useState, useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from '../components/navigation/Sidebar';
import { Header } from '../components/navigation/Header';
import { ImportRepoModal } from '../components/repositories/ImportRepoModal';
import { FloatingAssistantWidget } from '../components/assistant/FloatingAssistantWidget';
import { api } from '../services/api';
import { HealthStatus, Repository } from '../types';

export const AppLayout: React.FC<{
  onRepoImported?: (repo: Repository) => void;
  refreshTrigger: number;
  triggerRefresh: () => void;
}> = ({ onRepoImported, refreshTrigger, triggerRefresh }) => {
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);

  // Phase 7: Persistent Collapsible Sidebar
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('repovanta_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const handleToggleSidebar = () => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('repovanta_sidebar_collapsed', String(next));
      } catch (e) {
        console.warn('Could not save sidebar state to localStorage', e);
      }
      return next;
    });
  };

  const fetchHealth = async () => {
    try {
      setHealthLoading(true);
      const data = await api.getHealth();
      setHealth(data);
    } catch {
      setHealth({
        status: 'offline',
        app_name: 'RepoVanta',
        version: '0.1.0',
        environment: 'development',
        database: {
          type: 'MySQL',
          host: 'localhost',
          port: 3306,
          database: 'repovanta',
          status: 'disconnected',
          error: 'Backend or MySQL unreachable',
        },
        timestamp: new Date().toISOString(),
      });
    } finally {
      setHealthLoading(false);
    }
  };

  useEffect(() => {
    fetchHealth();
  }, [refreshTrigger]);

  const handleImportSuccess = (repo: Repository) => {
    triggerRefresh();
    if (onRepoImported) onRepoImported(repo);
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-rv-ivory dark:bg-rv-darkBg text-rv-brown dark:text-rv-darkText">
      {/* Sidebar Navigation - Fixed 100vh on left */}
      <Sidebar 
        onOpenImport={() => setIsImportOpen(true)}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={handleToggleSidebar}
      />

      {/* Main Content Area - Full height with independent scroll */}
      <div 
        className={`flex-1 flex flex-col h-screen overflow-hidden min-w-0 transition-all duration-300 ease-in-out ${
          isSidebarCollapsed ? 'ml-20' : 'ml-64'
        }`}
      >
        <Header 
          health={health} 
          healthLoading={healthLoading} 
          onRefreshHealth={fetchHealth} 
        />
        
        <main className="flex-1 overflow-y-auto min-w-0">
          <Outlet context={{ onOpenImport: () => setIsImportOpen(true) }} />
        </main>
      </div>

      {/* Global Floating AI Assistant Widget */}
      <FloatingAssistantWidget />

      {/* Global Repository Import Modal */}
      <ImportRepoModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onSuccess={handleImportSuccess}
      />
    </div>
  );
};
