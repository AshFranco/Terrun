import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { BottomSheet, Icon, ListGroup, ListRow } from '@/components';
import { t } from '@/i18n';
import { radius, useTheme, type ColorPalette } from '@/theme';

import { AvatarBadge } from './AvatarBadge';
import type { ProfilePhotoActions } from './useProfilePhoto';

const CAMERA_BUTTON = 34;
const CAMERA_ICON = 18;

export type EditablePhotoProps = {
  photoUrl: string | null;
  displayName: string;
  size: number;
  actions: ProfilePhotoActions;
};

/** Avatar with a camera button. With a photo it asks to change or remove it; without one it picks. */
export function EditablePhoto({
  photoUrl,
  displayName,
  size,
  actions,
}: EditablePhotoProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [isSheetOpen, setIsSheetOpen] = useState(false);

  return (
    <View>
      <Pressable
        onPress={() => (photoUrl ? setIsSheetOpen(true) : void actions.pick())}
        disabled={actions.isBusy}
        accessibilityRole="button"
        accessibilityLabel={t('profileEdit.photoSectionTitle')}
        accessibilityHint={t('profileEdit.changePhoto')}
        accessibilityState={{ disabled: actions.isBusy, busy: actions.isBusy }}
        testID="profile-photo-button"
      >
        <AvatarBadge
          photoUrl={photoUrl}
          displayName={displayName}
          size={size}
          testID="profile-edit-avatar"
        />
        <View style={styles.camera}>
          {actions.isBusy ? (
            <ActivityIndicator size="small" color={colors.background.primary} />
          ) : (
            <Icon name="camera" size={CAMERA_ICON} color={colors.background.primary} />
          )}
        </View>
      </Pressable>

      <BottomSheet
        isOpen={isSheetOpen}
        title={t('profileEdit.photoSectionTitle')}
        onClose={() => setIsSheetOpen(false)}
        testID="profile-photo-sheet"
      >
        <ListGroup variant="plain">
          <ListRow
            icon="photo"
            label={t('profileEdit.changePhoto')}
            onPress={() => {
              setIsSheetOpen(false);
              void actions.pick();
            }}
            testID="profile-change-photo-button"
          />
          <ListRow
            icon="trash"
            label={t('profileEdit.removePhoto')}
            onPress={() => {
              setIsSheetOpen(false);
              void actions.remove();
            }}
            testID="profile-remove-photo-button"
          />
        </ListGroup>
      </BottomSheet>
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    camera: {
      position: 'absolute',
      right: 2,
      bottom: 0,
      width: CAMERA_BUTTON,
      height: CAMERA_BUTTON,
      borderRadius: radius.full,
      backgroundColor: colors.text.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
}
