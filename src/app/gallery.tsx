import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Palette as PaletteIcon, Sparkles } from 'lucide-react-native';
import React, { memo, useCallback, useMemo, useState } from 'react';
import { PixelRatio, StyleSheet, Text, useWindowDimensions, View, type ListRenderItem } from 'react-native';

import { ScreenListShell } from '@/components/ScreenShell';
import {
  CloudBadge,
  CloudSegmentedTabs,
  EmptyState,
  FontFamilies,
  GlassCard,
  Radii,
  useTheme,
} from '@/design-system';
import { canAccessActivityLog } from '@/lib/auth/rbac';
import { TINYOS_IMAGE_BLURHASH, TINYOS_IMAGE_TRANSITION_MS } from '@/lib/imageConfig';
import type { ActivityLog } from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';

const galleryKeyExtractor = (item: ActivityLog) => item.id;
const GALLERY_ITEM_GAP = 12;
const GALLERY_ROW_HEIGHT = 250;

const GalleryPhotoCard = memo(function GalleryPhotoCard({
  item,
  childFirstName,
  onOpenMedia,
}: {
  item: ActivityLog;
  childFirstName?: string;
  onOpenMedia: (mediaId: string) => void;
}) {
  const { colors } = useTheme();
  const handlePress = useCallback(() => {
    onOpenMedia(item.id);
  }, [item.id, onOpenMedia]);

  return (
    <GlassCard style={styles.photoCard} onPress={handlePress}>
      <View style={styles.imgWrap}>
        <Image
          source={{ uri: item.mediaUri! }}
          cachePolicy="memory-disk"
          placeholder={{ blurhash: TINYOS_IMAGE_BLURHASH }}
          recyclingKey={item.id}
          transition={TINYOS_IMAGE_TRANSITION_MS}
          style={styles.img}
          contentFit="cover"
        />
        <View style={styles.badgePos}>
          <CloudBadge
            label={childFirstName ?? 'Studio'}
            tone={item.type === 'activity' ? 'blush' : 'lavender'}
          />
        </View>
      </View>
      <Text numberOfLines={2} style={[styles.caption, { color: colors.textPrimary }]}>
        {item.title}
      </Text>
      <View style={styles.metaLine}>
        {item.type === 'activity' ? (
          <PaletteIcon size={12} color={colors.brandPrimaryText} />
        ) : (
          <Sparkles size={12} color={colors.brandPrimaryText} />
        )}
        <Text numberOfLines={1} style={[styles.meta, { color: colors.textMuted, flexShrink: 1 }]}>
          By {item.authorName}
        </Text>
      </View>
    </GlassCard>
  );
});

export default function ParentGalleryScreen() {
  const { width } = useWindowDimensions();
  const fontScale = PixelRatio.getFontScale?.() ?? 1;
  const numColumns = width >= 900 ? 3 : 2;

  const currentUser = useAppStore((s) => s.currentUser);
  const activityLogs = useAppStore((s) => s.activityLogs);
  const children = useAppStore((s) => s.children);
  const [filter, setFilter] = useState<'all' | 'artwork'>('all');

  const childNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of children) {
      map.set(c.id, c.firstName);
    }
    return map;
  }, [children]);

  const mediaLogs = useMemo(() => {
    const withMedia = activityLogs.filter(
      (l) => Boolean(l.mediaUri) && canAccessActivityLog(currentUser, l, children)
    );
    if (filter === 'artwork') {
      return withMedia.filter((l) => l.type === 'activity');
    }
    return withMedia;
  }, [activityLogs, children, currentUser, filter]);

  const handleOpenMedia = useCallback((mediaId: string) => {
    router.push({ pathname: '/media/[mediaId]', params: { mediaId } });
  }, []);

  const renderGalleryItem = useCallback<ListRenderItem<ActivityLog>>(
    ({ item }) => (
      <GalleryPhotoCard
        item={item}
        childFirstName={childNameById.get(item.childId)}
        onOpenMedia={handleOpenMedia}
      />
    ),
    [childNameById, handleOpenMedia]
  );

  const getGalleryItemLayout = useMemo(
    () =>
      fontScale <= 1.15
        ? (_data: ArrayLike<ActivityLog> | null | undefined, index: number) => {
            const row = Math.floor(index / numColumns);
            return {
              length: GALLERY_ROW_HEIGHT,
              offset: (GALLERY_ROW_HEIGHT + GALLERY_ITEM_GAP) * row,
              index,
            };
          }
        : undefined,
    [fontScale, numColumns]
  );

  const listHeader = useMemo(
    () => (
      <CloudSegmentedTabs
        items={[
          { key: 'all', label: 'All Moments' },
          { key: 'artwork', label: 'Child Artwork' },
        ]}
        value={filter}
        onChange={setFilter}
      />
    ),
    [filter]
  );

  return (
    <ScreenListShell<ActivityLog>
      listKey={`gallery-${numColumns}`}
      title="Studio Gallery"
      subtitle="Classroom memories & child artwork"
      showBack
      backFallback="/(parent)/today"
      data={mediaLogs}
      keyExtractor={galleryKeyExtractor}
      numColumns={numColumns}
      itemGap={GALLERY_ITEM_GAP}
      initialNumToRender={6}
      maxToRenderPerBatch={6}
      windowSize={5}
      getItemLayout={getGalleryItemLayout}
      listHeader={listHeader}
      ListEmptyComponent={
        <EmptyState
          variant="empty"
          title="No photos in this folder yet"
          subtitle="As teachers share classroom art and joyful discoveries, they appear gently here."
        />
      }
      renderItem={renderGalleryItem}
    />
  );
}

const styles = StyleSheet.create({
  photoCard: {
    flex: 1,
    minWidth: 0,
  },
  imgWrap: {
    width: '100%',
    height: 150,
    borderRadius: Radii.md,
    overflow: 'hidden',
    position: 'relative',
  },
  img: { width: '100%', height: '100%' },
  badgePos: { position: 'absolute', left: 8, bottom: 8 },
  caption: { fontFamily: FontFamilies.bold, fontSize: 14, marginTop: 4, minHeight: 36 },
  metaLine: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  meta: { fontFamily: FontFamilies.medium, fontSize: 12 },
});
