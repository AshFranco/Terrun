import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { ActivityRoute, ActivityZone } from '@/api';
import { Button, HeroScreen, Icon, type HeroScreenProps, type IconName } from '@/components';
import { t } from '@/i18n';
import { MapButton } from '@/map/base';
import { RouteMap } from '@/map/route';
import { layout, spacing, typography, useTheme, type ColorPalette } from '@/theme';

/** Height of the visible map, and of the strip that replaces it when there is no route. */
const MAP_HEIGHT = 206;
const EMPTY_HEIGHT = 132;

export type RouteScreenButton = {
  icon: IconName;
  label: string;
  onPress: () => void;
  testID: string;
};

export type RouteScreenProps = Pick<HeroScreenProps, 'children' | 'footer'> & {
  route: ActivityRoute | undefined;
  zones?: readonly ActivityZone[];
  /** Why there is no route: being processed, hidden, with an error. */
  emptyText: string;
  onRetryRoute?: () => void;
  leftButton?: RouteScreenButton;
  rightButton?: RouteScreenButton;
  testID?: string;
};

function CornerButton({ icon, label, onPress, testID }: RouteScreenButton): React.JSX.Element {
  return (
    <MapButton label={label} onPress={onPress} testID={testID}>
      <Icon name={icon} />
    </MapButton>
  );
}

/** Screen of an activity: its route at the top and the rest in a sheet over it (P-09, P-11). */
export function RouteScreen({
  route,
  zones,
  emptyText,
  onRetryRoute,
  leftButton,
  rightButton,
  children,
  footer,
  testID,
}: RouteScreenProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const hasRoute = Boolean(route?.geometry);

  return (
    <HeroScreen
      visibleHeight={hasRoute ? MAP_HEIGHT : EMPTY_HEIGHT}
      hasMapCredit={hasRoute}
      renderMap={(height) =>
        hasRoute ? <RouteMap route={route} zones={zones} backdropHeight={height} /> : null
      }
      header={
        <View style={styles.header}>
          <View style={styles.buttons}>
            {leftButton ? <CornerButton {...leftButton} /> : <View />}
            {rightButton ? <CornerButton {...rightButton} /> : null}
          </View>
          {hasRoute ? null : (
            <View style={styles.empty}>
              <Text style={styles.emptyText} testID="activity-route-empty">
                {emptyText}
              </Text>
              {onRetryRoute ? (
                <Button
                  label={t('activities.detail.retry')}
                  variant="ghost"
                  tone="neutral"
                  onPress={onRetryRoute}
                  style={styles.retry}
                  testID="activity-route-retry"
                />
              ) : null}
            </View>
          )}
        </View>
      }
      footer={footer}
      testID={testID}
    >
      {children}
    </HeroScreen>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    header: { flex: 1, marginHorizontal: -(spacing.xl - spacing.md - 2), paddingTop: spacing.xs },
    buttons: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      minHeight: layout.minTouchTargetSize,
    },
    empty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    retry: { alignSelf: 'center' },
    emptyText: {
      ...typography.scale.bodySm,
      color: colors.text.secondary,
      textAlign: 'center',
    },
  });
}
