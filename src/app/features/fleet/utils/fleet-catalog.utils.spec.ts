import { of } from 'rxjs';
import { ApiClient } from '../../../core/api/api-client.service';
import { loadFleetCatalog } from './fleet-catalog.utils';

describe('Fleet catalog pagination', () => {
  it('retrieves subsequent pages and stops when nextPage is absent', (done) => {
    const getPaginated = jasmine.createSpy('getPaginated').and.returnValues(
      of({ items: [{ id: 'a' }], meta: { page: 1, hasNext: true, nextPage: 2 } }),
      of({ items: [{ id: 'b' }], meta: { page: 2, hasNext: false } }),
    );
    const api = { getPaginated } as unknown as ApiClient;
    loadFleetCatalog<{ id: string }>(api, '/vehicle-types').subscribe({
      next: (items) => {
        expect(items).toEqual([{ id: 'a' }, { id: 'b' }]);
        expect(getPaginated).toHaveBeenCalledTimes(2);
        expect(getPaginated.calls.mostRecent().args[1].params).toEqual({ page: 2, limit: 100, isActive: true });
        done();
      },
      error: done.fail,
    });
  });
});
