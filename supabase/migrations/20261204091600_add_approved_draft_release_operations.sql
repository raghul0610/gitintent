alter table public.cloud_operation_plans
  drop constraint if exists cloud_operation_plans_operation_type_check;
alter table public.cloud_operation_plans
  add constraint cloud_operation_plans_operation_type_check
  check (operation_type in ('commit-files','close-pull-request','create-issue','update-issue','create-release-draft','publish-release','merge-pull-request','submit-pull-request-review'));
