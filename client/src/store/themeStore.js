import { create } from 'zustand';
import { persist } from 'zustand/middleware';

const useThemeStore = create(
  persist(
    (set, get) => ({
      theme: 'light', // 'light' | 'dark'

      // Actions
      setTheme: (theme) => {
        set({ theme });
      },

      toggleTheme: () => {
        const { theme } = get();
        set({ theme: theme === 'light' ? 'dark' : 'light' });
      },

      // Initialize theme based on system preference
      initializeTheme: () => {
        const { theme } = get();
        
        // If no theme is set, use system preference
        if (!theme) {
          const systemTheme = window.matchMedia('(prefers-color-scheme: dark)').matches 
            ? 'dark' 
            : 'light';
          set({ theme: systemTheme });
        }
      },
    }),
    {
      name: 'theme-storage',
      partialize: (state) => ({
        theme: state.theme,
      }),
    }
  )
);

export { useThemeStore };