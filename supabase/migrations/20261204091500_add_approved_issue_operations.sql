alter table public.cloud_operation_plans
  drop constraint if exists cloud_operation_plans_operation_type_check,
  drop constraint if exists cloud_operation_plans_files_check,
  drop constraint if exists cloud_operation_plans_pull_request_check;

alter table public.cloud_operation_plans
  add column if not exists operation_payload jsonb not null default '{}'::jsonb,
  add column if not exists issue_number integer,
  add column if not exists issue_updated_at timestamptz;

alter table public.cloud_operation_plans
  add constraint cloud_operation_plans_operation_type_check
    check (operation_type in ('commit-files','close-pull-request','create-issue','update-issue','create-release-draft','publish-release','merge-pull-request','submit-pull-request-review')),
  add constraint cloud_operation_plans_files_check
    check (
      jsonb_typeof(files) = 'array'
      and (
        (operation_type = 'commit-files' and jsonb_array_length(files) between 1 and 20)
        or
        (operation_type <> 'commit-files' and jsonb_array_length(files) = 0)
      )
    ),
  add constraint cloud_operation_plans_pull_request_check
    check (
      (operation_type in ('close-pull-request','merge-pull-request','submit-pull-request-review') and pull_request_number is not null and pull_request_number > 0 and pull_request_head_sha ~ '^[0-9a-f]{40}
    ),
  add constraint cloud_operation_plans_issue_check
    check (
      (operation_type = 'update-issue' and issue_number is not null and issue_number > 0 and issue_updated_at is not null)
      or
      (operation_type <> 'update-issue' and issue_number is null and issue_updated_at is null)
    );
)
      or
      (operation_type not in ('close-pull-request','merge-pull-request','submit-pull-request-review') and pull_request_number is null and pull_request_head_sha is null)
    ),
  add constraint cloud_operation_plans_issue_check
    check (
      (operation_type = 'update-issue' and issue_number is not null and issue_number > 0 and issue_updated_at is not null)
      or
      (operation_type <> 'update-issue' and issue_number is null and issue_updated_at is null)
    );
