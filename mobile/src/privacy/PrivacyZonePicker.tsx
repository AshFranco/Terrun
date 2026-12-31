import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { CreatePrivacyZoneRequest } from '@/api';
import { Button, TextField } from '@/components';
import { t } from '@/i18n';
import {
  BaseMap,
  DEFAULT_MAP_CENTER,
  isNativeMapLibreAvailable,
  loadMapLibreModule,
} from '@/map/base';
import {
  icon,
  layout,
  opacity,
  radius as cornerRadius,
  spacing,
  typography,
  useTheme,
  type ColorPalette,
} from '@/theme';

import { circlePolygon } from './circle';

const NAME_MAX_LENGTH = 40;
const RADIUS_OPTIONS_M = [200, 500, 1000] as const;
/** From this zoom up the pin can be placed on a street and not on a whole city. */
const MIN_PICK_ZOOM = 14;

export type PrivacyZonePickerProps = {
  isSaving: boolean;
  errorMessage: string | null;
  onSave: (request: CreatePrivacyZoneRequest) => void;
  onCancel: () => void;
};

/** The runner moves the map under a fixed pin: it works at home and from anywhere else. */
export function PrivacyZonePicker({
  isSaving,
  errorMessage,
  onSave,
  onCancel,
}: PrivacyZonePickerProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState<string>();
  const [radiusM, setRadiusM] = useState<number>(RADIUS_OPTIONS_M[0]);
  const [view, setView] = useState<{ center: [number, number]; zoom: number }>({
    center: [DEFAULT_MAP_CENTER[0], DEFAULT_MAP_CENTER[1]],
    zoom: 0,
  });
  const isCloseEnough = view.zoom >= MIN_PICK_ZOOM;
  const circle = useMemo(() => circlePolygon(view.center, radiusM), [radiusM, view.center]);

  const save = () => {
    if (name.trim().length === 0) {
      setNameError(t('privacy.zones.nameError'));
      return;
    }

    onSave({ name: name.trim(), lon: view.center[0], lat: view.center[1], radiusM });
  };

  return (
    <SafeAreaView style={styles.screen} testID="privacy-zone-picker">
      <KeyboardAvoidingView style={styles.screen} behavior="padding">
        <View style={styles.map}>
          <BaseMap
            onViewportChange={({ center, zoom }) =>
              setView({ center: [center[0], center[1]], zoom })
            }
            overlay={
              <View style={styles.pinLayer} pointerEvents="none">
                <Ionicons name="location" size={icon.size} color={colors.text.primary} />
              </View>
            }
          >
            {isNativeMapLibreAvailable() ? <PrivacyCircle data={circle} /> : null}
          </BaseMap>
        </View>
        <View style={styles.panel}>
          <Text style={styles.hint} testID="privacy-zone-hint">
            {t(isCloseEnough ? 'privacy.zones.pickHint' : 'privacy.zones.zoomHint')}
          </Text>
          <View style={styles.radii} accessibilityRole="radiogroup">
            {RADIUS_OPTIONS_M.map((option) => {
              const isSelected = option === radiusM;
              return (
                <Pressable
                  key={option}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: isSelected }}
                  accessibilityLabel={t('privacy.zones.radiusAccessibility', { meters: option })}
                  onPress={() => setRadiusM(option)}
                  style={[styles.chip, isSelected && styles.chipSelected]}
                  testID={`privacy-zone-radius-${option}`}
                >
                  <Text style={styles.chipText}>
                    {t('privacy.zones.meters', { meters: option })}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <TextField
            label={t('privacy.zones.nameLabel')}
            placeholder={t('privacy.zones.namePlaceholder')}
            value={name}
            onChangeText={(text) => {
              setName(text);
              setNameError(undefined);
            }}
            maxLength={NAME_MAX_LENGTH}
            errorText={nameError}
            testID="privacy-zone-name"
          />
          {errorMessage ? (
            <Text style={styles.error} accessibilityRole="alert">
              {errorMessage}
            </Text>
          ) : null}
          <Button
            label={t('privacy.zones.save')}
            onPress={save}
            disabled={!isCloseEnough}
            loading={isSaving}
            fullWidth
            testID="privacy-zone-save"
          />
          <Button
            label={t('privacy.zones.cancel')}
            variant="ghost"
            onPress={onCancel}
            disabled={isSaving}
            fullWidth
            testID="privacy-zone-cancel"
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function PrivacyCircle({ data }: { data: ReturnType<typeof circlePolygon> }): React.JSX.Element {
  const { colors } = useTheme();
  const { GeoJSONSource, Layer } = loadMapLibreModule();
  return (
    <GeoJSONSource id="privacy-zone-source" data={data}>
      <Layer
        id="privacy-zone-fill"
        type="fill"
        paint={{ 'fill-color': colors.text.primary, 'fill-opacity': opacity.fillTerritory }}
      />
      <Layer
        id="privacy-zone-line"
        type="line"
        paint={{ 'line-color': colors.text.primary, 'line-width': 2 }}
      />
    </GeoJSONSource>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background.primary },
    map: { flex: 1 },
    pinLayer: {
      ...StyleSheet.absoluteFillObject,
      alignItems: 'center',
      justifyContent: 'center',
      // The tip of the pin, not its middle, marks the point
      paddingBottom: icon.size,
    },
    panel: { padding: spacing.lg, gap: spacing.sm },
    hint: { ...typography.scale.body, color: colors.text.secondary },
    radii: { flexDirection: 'row', gap: spacing.sm },
    chip: {
      flex: 1,
      minHeight: layout.minTouchTargetSize,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: cornerRadius.full,
      borderWidth: 1,
      borderColor: colors.border.subtle,
    },
    chipSelected: { borderColor: colors.text.primary, backgroundColor: colors.background.elevated },
    chipText: { ...typography.scale.label, color: colors.text.primary },
    error: { ...typography.scale.label, color: colors.text.primary },
  });
}
