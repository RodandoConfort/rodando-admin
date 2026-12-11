import { Injectable, inject } from '@angular/core';
import { EMPTY, expand, forkJoin, map, reduce } from 'rxjs';
import type { Observable } from 'rxjs';

import { ApiClient } from '../../../../core/api/api-client.service';
import { QueryParams } from '../../../../core/api/query-builder.util';

import {
  CreatePricePolicyPayload,
  PricePoliciesQuery,
  PricePolicy,
  UpdatePricePolicyPayload,
  PricePreviewRequest, PriceScenarioRequest, PricePreviewResult, PreviewCatalogs, GeographyCatalogs, CatalogOption,
} from './price-policies.models';

const PRICE_POLICIES_URL = '/price-policies';

@Injectable()
export class PricePoliciesHttp {
  private readonly api = inject(ApiClient);

  getPolicies(query: PricePoliciesQuery) {
    return this.api.getPaginated<PricePolicy>(PRICE_POLICIES_URL, {
      params: this.buildQueryParams(query),
    });
  }

  getPolicyById(id: string) {
    return this.api.getData<PricePolicy>(`${PRICE_POLICIES_URL}/${id}`);
  }

  createPolicy(payload: CreatePricePolicyPayload) {
    return this.api.postData<PricePolicy, CreatePricePolicyPayload>(
      PRICE_POLICIES_URL,
      payload,
    );
  }

  updatePolicy(id: string, payload: UpdatePricePolicyPayload) {
    return this.api
      .patch<PricePolicy, UpdatePricePolicyPayload>(
        `${PRICE_POLICIES_URL}/${id}`,
        payload,
      )
      .pipe(map((result) => result.data));
  }

  setPolicyActive(id: string, active: boolean) {
    return this.api
      .patch<PricePolicy, { active: boolean }>(
        `${PRICE_POLICIES_URL}/${id}/active`,
        { active },
      )
      .pipe(map((result) => result.data));
  }

  /** Run the same engine as passenger estimates, or a read-only hypothetical scenario. */
  preview(payload: PricePreviewRequest | PriceScenarioRequest, scenario = false) {
    return this.api.postData<PricePreviewResult, PricePreviewRequest | PriceScenarioRequest>(
      PRICE_POLICIES_URL + (scenario ? '/preview/scenario' : '/preview'), payload);
  }

  /** Load complete catalogs independently of list pagination and filters. */
  getPreviewCatalogs(): Observable<PreviewCatalogs> {
    return forkJoin({ categories: this.allPages<CatalogOption>('/vehicle-categories', { isActive: true }), classes: this.allPages<CatalogOption>('/vehicle-service-classes', { isActive: true }), policies: this.allPages<PricePolicy>(PRICE_POLICIES_URL, { active: true }) });
  }

  /** Include inactive geographical targets so an existing policy can still be edited. */
  getGeographyCatalogs(): Observable<GeographyCatalogs> {
    return forkJoin({ cities: this.allPages<CatalogOption>('/cities', {}), zones: this.allPages<CatalogOption>('/zones', {}) });
  }

  private allPages<T>(path: string, filters: QueryParams): Observable<T[]> {
    const load = (page: number) => this.api.getPaginated<T>(path, { params: { ...filters, page, limit: 100 } });
    return load(1).pipe(
      expand(({ meta }) => {
        const nextPage = meta.nextPage;
        // Pagination metadata may omit nextPage or return null on the last page.
        return meta.hasNext && typeof nextPage === 'number' && Number.isInteger(nextPage) && nextPage > meta.page
          ? load(nextPage)
          : EMPTY;
      }),
      reduce((items, response) => items.concat(response.items), [] as T[]),
    );
  }

  private buildQueryParams(query: PricePoliciesQuery): QueryParams | undefined {
    const params: QueryParams = {};

    const search = query.search?.trim();

    if (search) {
      params['q'] = search;
    }

    if (query.scopeType) {
      params['scopeType'] = query.scopeType;
    }

    if (query.cityId) {
      params['cityId'] = query.cityId;
    }

    if (query.zoneId) {
      params['zoneId'] = query.zoneId;
    }

    if (query.active !== undefined && query.active !== null) {
      params['active'] = query.active;
    }

    if (query.page && query.page > 1) {
      params['page'] = query.page;
    }

    if (query.limit && query.limit !== 10) {
      params['limit'] = query.limit;
    }

    return Object.keys(params).length > 0 ? params : undefined;
  }
}
