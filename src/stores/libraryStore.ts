import { create } from 'zustand';

interface LibraryState {
  search: string;
  setSearch: (search: string) => void;
}

export const useLibraryStore = create<LibraryState>((set) => ({
  search: '',
  setSearch: (search) => set({ search }),
}));
