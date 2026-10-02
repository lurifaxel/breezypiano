export type AccountPersistenceMode = 'browser' | 'account';

let mode: AccountPersistenceMode = 'browser';

export const isBrowserPersistenceMode = () => mode === 'browser';
export const setAccountPersistenceMode = (next: AccountPersistenceMode) => { mode = next; };
export const updateAccountPersistenceMode = (next: AccountPersistenceMode, updateState: (mode: AccountPersistenceMode) => void) => {
  setAccountPersistenceMode(next);
  updateState(next);
};
