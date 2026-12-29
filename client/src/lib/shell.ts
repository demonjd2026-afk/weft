import { useOutletContext } from 'react-router';
import type { Chat } from './useChat';

export interface ShellContext {
  chat: Chat;
  openAssistant: () => void;
  createNote: (input: { title?: string; body?: string }) => void;
}
export const useShell = () => useOutletContext<ShellContext>();
