import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import {
  AlertCircle,
  Baby,
  BookOpen,
  Camera,
  Check,
  HeartHandshake,
  Moon,
  Palette as PaletteIcon,
  Pill,
  Sparkles,
  Utensils,
} from 'lucide-react-native';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { ScreenShell } from '@/components/ScreenShell';
import {
  CloudBadge,
  CloudChip,
  FontFamilies,
  GlassButton,
  GlassCard,
  GlassInput,
  type GlassInputHandle,
  HorizontalChipScroller,
  Radii,
  useTheme,
} from '@/design-system';
import { getAccessibleClassrooms } from '@/lib/auth/rbac';
import { haptics } from '@/lib/haptics';
import { OBSERVATION_TEMPLATES } from '@/lib/lavenderSeed';
import type { ActivityType } from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';
import { useToastStore } from '@/stores/toastStore';

const ACTIVITY_OPTIONS: {
  type: ActivityType;
  defaultTitle: string;
  Icon: React.ComponentType<any>;
}[] = [
  { type: 'meal', defaultTitle: 'Lunch / Bottle', Icon: Utensils },
  { type: 'nap', defaultTitle: 'Afternoon Nap', Icon: Moon },
  { type: 'diaper', defaultTitle: 'Diaper Check', Icon: Baby },
  { type: 'potty', defaultTitle: 'Potty Success', Icon: Baby },
  { type: 'mood', defaultTitle: 'Happy & Engaged', Icon: HeartHandshake },
  { type: 'activity', defaultTitle: 'Sensory Studio', Icon: PaletteIcon },
  { type: 'medication', defaultTitle: 'Medication Administered', Icon: Pill },
  { type: 'incident', defaultTitle: 'Minor Incident Report', Icon: AlertCircle },
];

export default function TeacherLogScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();

  const currentUser = useAppStore((s) => s.currentUser);
  const classrooms = useAppStore((s) => s.classrooms);
  const children = useAppStore((s) => s.children);
  const activeClassroomId = useAppStore((s) => s.activeClassroomId);
  const addActivityLog = useAppStore((s) => s.addActivityLog);
  const sendEndOfDayReports = useAppStore((s) => s.sendEndOfDayReports);

  const visibleRooms = useMemo(
    () => getAccessibleClassrooms(currentUser, classrooms),
    [classrooms, currentUser]
  );
  const room = visibleRooms.find((c) => c.id === activeClassroomId) ?? visibleRooms[0];
  const roomChildren = useMemo(
    () => children.filter((c) => c.classroomId === room?.id),
    [children, room?.id]
  );

  const [selectedIds, setSelectedIds] = useState<string[]>(
    roomChildren[0] ? [roomChildren[0].id] : []
  );
  const [selectedType, setSelectedType] = useState<ActivityType>('activity');
  const [activeTemplateId, setActiveTemplateId] = useState<string | null>(null);
  const [title, setTitle] = useState('Sensory & Art Discovery');
  const [notes, setNotes] = useState('');
  const [titleError, setTitleError] = useState<string | null>(null);
  const [mediaUri, setMediaUri] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const titleRef = useRef<GlassInputHandle>(null);
  const notesRef = useRef<GlassInputHandle>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) {
        clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const toggleChild = (id: string) => {
    haptics.selection();
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectAll = () => {
    haptics.light();
    setSelectedIds(roomChildren.map((c) => c.id));
  };

  const pickPhoto = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.7,
    }).catch(() => null);
    if (res && !res.canceled && res.assets[0]) {
      setMediaUri(res.assets[0].uri);
    }
  };

  const submitLog = () => {
    if (selectedIds.length === 0) {
      Alert.alert('Select Children', 'Tap at least one child chip to log this observation.');
      return;
    }
    if (!title.trim()) {
      haptics.error();
      setTitleError('Enter a headline for this observation.');
      titleRef.current?.focus();
      return;
    }
    setTitleError(null);
    haptics.success();
    addActivityLog({
      childIds: selectedIds,
      type: selectedType,
      title: title.trim() || selectedType,
      notes: notes.trim() || undefined,
      mediaUri,
      requiresParentAck: selectedType === 'incident',
    });
    const msg = t('teacher.batchLogSuccess', { count: selectedIds.length });
    setFeedback(msg);
    useToastStore.getState().show({ title: 'Daily Observation Saved', message: msg, tone: 'violet' });
    setNotes('');
    setMediaUri(null);
    setActiveTemplateId(null);
    if (feedbackTimerRef.current) {
      clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = setTimeout(() => setFeedback(null), 2600);
  };

  const handleEod = () => {
    if (!room) return;
    haptics.success();
    const sentCount = sendEndOfDayReports(room.id);
    Alert.alert('End-of-Day Reports Sent', `Delivered live summaries for ${sentCount} children.`);
  };

  return (
    <ScreenShell title="Observations & Reports" subtitle={room?.name}>
      {/* Observation Template Library */}
      <GlassCard style={styles.cardGap}>
        <View style={styles.batchHeader}>
          <View style={styles.templateTitleRow}>
            <BookOpen size={16} color={colors.brandPrimaryText} />
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              Observation Templates
            </Text>
          </View>
          <CloudBadge label="Quick Fill" tone="blush" />
        </View>
        <HorizontalChipScroller
          data={OBSERVATION_TEMPLATES}
          keyExtractor={(tpl) => tpl.id}
          selectedKey={activeTemplateId}
          style={styles.horizontalScroll}
          contentContainerStyle={styles.chipWrap}
          renderItem={(tpl) => (
            <CloudChip
              label={tpl.title}
              selected={activeTemplateId === tpl.id}
              onPress={() => {
                setActiveTemplateId(tpl.id);
                setSelectedType(tpl.type);
                setTitle(tpl.title);
                setNotes(tpl.defaultNotes);
              }}
            />
          )}
        />
      </GlassCard>

      {/* Batch Child Picker */}
      <GlassCard style={styles.cardGap}>
        <View style={styles.batchHeader}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            {t('teacher.batchSelect', { count: selectedIds.length })}
          </Text>
          <Pressable onPress={selectAll} hitSlop={8}>
            <Text style={[styles.selectAll, { color: colors.linkText }]}>Select All</Text>
          </Pressable>
        </View>
        <View style={styles.chipWrap}>
          {roomChildren.map((child) => {
            const active = selectedIds.includes(child.id);
            return (
              <Pressable
                key={child.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: active }}
                accessibilityLabel={child.firstName}
                onPress={() => toggleChild(child.id)}
                style={[
                  styles.childChip,
                  {
                    backgroundColor: active ? colors.brandPrimary : colors.chipBg,
                    borderColor: active ? colors.brandPrimary : colors.cardBorder,
                  },
                ]}
              >
                {active ? <Check size={13} color={colors.textOnViolet} /> : null}
                <Text
                  style={[
                    styles.childChipText,
                    { color: active ? colors.textOnViolet : colors.textPrimary },
                  ]}
                >
                  {child.firstName}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </GlassCard>

      {/* Activity Type Grid */}
      <View style={styles.typeGrid}>
        {ACTIVITY_OPTIONS.map(({ type, defaultTitle, Icon }) => {
          const active = selectedType === type;
          const isIncident = type === 'incident';
          return (
            <Pressable
              key={type}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={t(`teacher.types.${type}`)}
              onPress={() => {
                haptics.selection();
                setSelectedType(type);
                setTitle(defaultTitle);
              }}
              style={[
                styles.typeTile,
                {
                  backgroundColor: active
                    ? isIncident
                      ? colors.brandPink
                      : colors.brandPrimary
                    : colors.cardBg,
                  borderColor: active
                    ? isIncident
                      ? colors.brandPinkText
                      : colors.brandPrimary
                    : colors.cardBorder,
                },
              ]}
            >
              <Icon
                size={20}
                color={
                  active
                    ? isIncident
                      ? colors.textOnBrightBlush
                      : colors.textOnViolet
                    : colors.brandPrimaryText
                }
              />
              <Text
                style={[
                  styles.typeText,
                  {
                    color: active
                      ? isIncident
                        ? colors.textOnBrightBlush
                        : colors.textOnViolet
                      : colors.textPrimary,
                  },
                ]}
              >
                {t(`teacher.types.${type}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Details + Media */}
      <GlassCard elevated style={styles.formCard}>
        <GlassInput
          ref={titleRef}
          name="observation-headline"
          label="Headline"
          value={title}
          onChangeText={(next) => {
            setTitle(next);
            setTitleError(null);
          }}
          autoCapitalize="sentences"
          returnKeyType="next"
          blurOnSubmit={false}
          onSubmitEditing={() => notesRef.current?.focus()}
          error={titleError ?? undefined}
        />
        <GlassInput
          ref={notesRef}
          name="observation-notes"
          label="Observation Notes"
          value={notes}
          onChangeText={setNotes}
          multiline
          autoCapitalize="sentences"
          placeholder="Noticed calm focus at the painting easel and kind turn-taking…"
        />

        {mediaUri ? (
          <Image
            source={{ uri: mediaUri }}
            cachePolicy="memory-disk"
            contentFit="cover"
            style={styles.previewImg}
          />
        ) : null}

        <View style={styles.btnRow}>
          <GlassButton
            label={t('teacher.addPhoto')}
            variant="secondary"
            icon={<Camera size={16} color={colors.textPrimary} />}
            onPress={pickPhoto}
            style={styles.actionBtn}
          />
          <GlassButton
            label={t('common.save')}
            variant="primary"
            onPress={submitLog}
            style={styles.saveBtn}
          />
        </View>

        {feedback ? (
          <Text style={[styles.feedbackText, { color: colors.linkText }]}>{feedback}</Text>
        ) : null}
      </GlassCard>

      <GlassButton
        label={t('teacher.generateEod')}
        variant="blush"
        icon={<Sparkles size={16} color={colors.textOnBrightBlush} />}
        onPress={handleEod}
      />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  cardGap: { gap: 10 },
  horizontalScroll: { flexGrow: 0, flexShrink: 0 },
  templateTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  batchHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  sectionTitle: { fontFamily: FontFamilies.bold, fontSize: 15 },
  selectAll: { fontFamily: FontFamilies.bold, fontSize: 13 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  childChip: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  childChipText: { fontFamily: FontFamilies.semibold, fontSize: 13 },
  typeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  typeTile: {
    flexBasis: '22%',
    minWidth: 82,
    flexGrow: 1,
    minHeight: 68,
    borderRadius: 20,
    borderWidth: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 6,
  },
  typeText: { fontFamily: FontFamilies.semibold, fontSize: 12, textAlign: 'center' },
  formCard: { gap: 12 },
  previewImg: { width: '100%', height: 140, borderRadius: 16 },
  btnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 },
  actionBtn: { flexGrow: 1, minWidth: 130 },
  saveBtn: { flexGrow: 1, minWidth: 130 },
  feedbackText: { fontFamily: FontFamilies.bold, fontSize: 13, textAlign: 'center' },
});
