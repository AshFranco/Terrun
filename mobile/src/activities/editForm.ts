import type {
  ActivityResponse,
  ActivityType,
  ActivityVisibility,
  UpdateActivityRequest,
} from '@/api';
import { t } from '@/i18n';

export const ACTIVITY_TITLE_MAX_LENGTH = 80;
export const ACTIVITY_DESCRIPTION_MAX_LENGTH = 500;

export type ActivityEditValues = {
  title: string;
  description: string;
  type: ActivityType;
  visibility: ActivityVisibility;
};

export type ActivityEditErrors = {
  title?: string;
  description?: string;
};

export function activityToEditValues(activity: ActivityResponse): ActivityEditValues {
  return {
    title: activity.title ?? '',
    description: activity.description ?? '',
    type: activity.type,
    visibility: activity.visibility,
  };
}

export function validateActivityEdit(values: ActivityEditValues): ActivityEditErrors {
  const errors: ActivityEditErrors = {};

  if (values.title.trim().length > ACTIVITY_TITLE_MAX_LENGTH) {
    errors.title = t('activities.edit.validation.titleTooLong');
  }
  if (values.description.trim().length > ACTIVITY_DESCRIPTION_MAX_LENGTH) {
    errors.description = t('activities.edit.validation.descriptionTooLong');
  }

  return errors;
}

function textOrNull(raw: string): string | null {
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Builds the JSON merge patch of `PATCH /activities/{id}` (LLD §3.3): only changed fields travel and
 * `null` clears the optional title and description. `type` and `visibility` can never be `null`.
 */
export function buildActivityPatch(
  current: ActivityResponse,
  values: ActivityEditValues,
): UpdateActivityRequest {
  const patch: UpdateActivityRequest = {};

  const nextTitle = textOrNull(values.title);
  if (nextTitle !== (current.title ?? null)) {
    patch.title = nextTitle;
  }

  const nextDescription = textOrNull(values.description);
  if (nextDescription !== (current.description ?? null)) {
    patch.description = nextDescription;
  }

  if (values.type !== current.type) {
    patch.type = values.type;
  }

  if (values.visibility !== current.visibility) {
    patch.visibility = values.visibility;
  }

  return patch;
}
