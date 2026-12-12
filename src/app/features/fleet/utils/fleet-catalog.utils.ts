import { EMPTY, expand, map, reduce, Observable } from 'rxjs';
import { ApiClient } from '../../../core/api/api-client.service';

/** Read all active catalog pages without changing the shared API client. */
export function loadFleetCatalog<T>(api: ApiClient, path: string): Observable<T[]> {
  const load = (page: number) => api.getPaginated<T>(path, { params: { page, limit: 100, isActive: true } });
  return load(1).pipe(
    expand(({ meta }) => {
      const next = meta.nextPage;
      return meta.hasNext && typeof next === 'number' && Number.isInteger(next) && next > meta.page ? load(next) : EMPTY;
    }),
    map(({ items }) => items),
    reduce((all, items) => all.concat(items), [] as T[]),
  );
}
