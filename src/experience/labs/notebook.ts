import type { CreateLab } from '../../shared/api.ts';
import { LIE_IDS, type LieId } from '../../shared/ids.ts';
import { Notebook } from '../ui/notebook.ts';

/** One page of the notebook. &page=heir, or nothing for the list. */
export const createLab: CreateLab = () => {
  document.querySelector('#title')?.remove();
  const book = new Notebook({ found: () => LIE_IDS.slice(0, 5), held: () => {}, go: () => {} });
  document.querySelector('#ui')?.append(book.root);
  const page = new URLSearchParams(location.search).get('page') as LieId | null;
  if (page && LIE_IDS.includes(page)) book.show(page);
  else book.showAll();
  return { update() {} };
};
