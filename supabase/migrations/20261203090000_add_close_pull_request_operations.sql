alter table public.cloud_operation_plans
  drop constraint if exists cloud_operation_plans_operation_type_check,
  drop constraint if exists cloud_operation_plans_files_check;

alter table public.cloud_operation_plans
  add column if not exists pull_request_number integer,
  add column if not exists pull_request_head_sha text;

alter table public.cloud_operation_plans
  add constraint cloud_operation_plans_operation_type_check
    check (operation_type in ('commit-files','close-pull-request')),
  add constraint cloud_operation_plans_files_check
    check (
      jsonb_typeof(files) = 'array'
      and (
        (operation_type = 'commit-files' and jsonb_array_length(files) between 1 and 20)
        or
        (operation_type = 'close-pull-request' and jsonb_array_length(files) = 0)
      )
    ),
  add constraint cloud_operation_plans_pull_request_check
    check (
      (operation_type = 'close-pull-request' and pull_request_number is not null and pull_request_number > 0 and pull_request_head_sha ~ '^[0-9a-f]{40}$')
      or
      (operation_type = 'commit-files' and pull_request_number is null and pull_request_head_sha is null)
    );
