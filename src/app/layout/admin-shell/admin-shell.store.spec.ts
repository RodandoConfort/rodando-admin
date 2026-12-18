import { TestBed } from '@angular/core/testing';
import { AdminShellStore } from './admin-shell.store';

describe('AdminShellStore navigation state', () => {
  it('keeps desktop and mobile navigation state independent', () => {
    const store = TestBed.inject(AdminShellStore);
    store.openMobileSidebar();
    store.toggleSidebarCollapsed();
    expect(store.mobileSidebarOpen()).toBeTrue();
    expect(store.sidebarCollapsed()).toBeTrue();
    store.closeMobileSidebar();
    expect(store.mobileSidebarOpen()).toBeFalse();
    expect(store.sidebarCollapsed()).toBeTrue();
  });

  it('updates the computed theme and persists the selection', () => {
    const key = 'rodando-admin-theme';
    const previous = localStorage.getItem(key);
    try {
      const store = TestBed.inject(AdminShellStore);
      store.setTheme('dark');
      expect(store.isDarkTheme()).toBeTrue();
      store.toggleTheme();
      expect(store.isDarkTheme()).toBeFalse();
      expect(localStorage.getItem(key)).toBe('light');
    } finally {
      if (previous === null) localStorage.removeItem(key);
      else localStorage.setItem(key, previous);
    }
  });
});
