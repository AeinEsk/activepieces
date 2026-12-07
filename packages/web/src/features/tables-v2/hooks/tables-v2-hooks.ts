import { ErrorCode, Permission } from '@activepieces/core-utils';
import {
  FieldType,
  TableV2FieldResponse,
  tryCatch,
  UncategorizedFolderId,
} from '@activepieces/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { functionalUpdate, SortingState, Updater } from '@tanstack/react-table';
import { t } from 'i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { internalErrorToast } from '@/components/ui/sonner';
import { useAuthorization } from '@/hooks/authorization-hooks';
import { api } from '@/lib/api';
import { authenticationSession } from '@/lib/authentication-session';

import { tablesV2Api } from '../api/tables-v2-api';
import { TableV2ViewFilter, TableV2ViewFilters } from '../lib/table-v2-filters';
import { tableV2ViewState } from '../lib/table-v2-view-state';
import { tablesV2QueryKeys, TableRef } from '../lib/tables-v2-query-keys';

import { tablesV2UiHooks } from './tables-v2-ui-hooks';

export const tablesV2Hooks = {
  useCanEditTable: () => useAuthorization().checkAccess(Permission.WRITE_TABLE),

  useTable: ({ tableExternalId }: TableRef) =>
    useQuery({
      queryKey: tablesV2QueryKeys.table({ tableExternalId }),
      queryFn: () => tablesV2Api.get({ tableExternalId }),
      refetchOnMount: 'always',
      retry: retryUnlessTableNotFound,
    }),

  useCreateTable: () => {
    const queryClient = useQueryClient();
    const navigate = useNavigate();
    return useMutation({
      mutationFn: async ({
        name,
        folderId,
      }: {
        name: string;
        folderId?: string;
      }) => {
        const table = await tablesV2Api.create({
          name,
          folderId: folderId === UncategorizedFolderId ? null : folderId,
        });
        const { error } = await tryCatch(() =>
          tablesV2Api.createField({
            tableExternalId: table.externalId,
            request: {
              name: t('Name'),
              type: FieldType.TEXT,
              description: null,
            },
          }),
        );
        if (error) {
          internalErrorToast();
        }
        return table;
      },
      onSuccess: async (table) => {
        await Promise.all(
          AUTOMATIONS_QUERY_KEYS.map((queryKey) =>
            queryClient.invalidateQueries({ queryKey: [queryKey] }),
          ),
        );
        navigate(
          authenticationSession.appendProjectRoutePrefix(
            `/tables-v2/${table.externalId}`,
          ),
        );
      },
      onError: () => internalErrorToast(),
    });
  },

  useFields: ({
    tableExternalId,
    refetchOnMount = 'always',
  }: TableRef & { refetchOnMount?: boolean | 'always' }) =>
    useQuery({
      queryKey: tablesV2QueryKeys.fields({ tableExternalId }),
      queryFn: () => tablesV2Api.listFields({ tableExternalId }),
      refetchOnMount,
      retry: retryUnlessTableNotFound,
    }),

  useView: ({
    tableExternalId,
    fields,
  }: TableRef & { fields: TableV2FieldResponse[] }) => {
    const [searchParams, setSearchParams] = useSearchParams();
    const fieldIds = fields.map((field) => field.externalId);
    const { filters, updateFilters } = tablesV2UiHooks.useFilters({
      tableExternalId,
    });
    return {
      sorting: tableV2ViewState.readSorting({ searchParams, fieldIds }),
      filters: filters.simple,
      advancedFilter: filters.advanced,
      setSorting: (sortingOrUpdater: Updater<SortingState>) =>
        setSearchParams(
          (current) =>
            tableV2ViewState.withSorting({
              searchParams: current,
              sorting: functionalUpdate(
                sortingOrUpdater,
                tableV2ViewState.readSorting({
                  searchParams: current,
                  fieldIds,
                }),
              ),
            }),
          { replace: true },
        ),
      setFilters: (simple: TableV2ViewFilter[]) =>
        updateFilters((current) => ({ ...current, simple })),
      setViewFilters: (viewFilters: TableV2ViewFilters) =>
        updateFilters(() => viewFilters),
    };
  },
};

function retryUnlessTableNotFound(failureCount: number, error: Error) {
  return (
    !api.isApError(error, ErrorCode.ENTITY_NOT_FOUND) &&
    failureCount < MAX_QUERY_RETRIES
  );
}

const MAX_QUERY_RETRIES = 3;
const AUTOMATIONS_QUERY_KEYS = [
  'root-tables-v2',
  'folders',
  'all-folder-contents',
];
