import * as ImagePicker from 'expo-image-picker';
import {
  AlertCircle,
  Baby,
  Camera,
  Check,
  HeartHandshake,
  Moon,
  Palette,
  Pill,
  Sparkles,
  Utensils,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { ScreenShell } from '@/components/ScreenShell';
import {
  Accents,
  FontFamilies,
  GlassButton,
  GlassCard,
  GlassInput,
  HorizontalChipRow,
  Radii,
  useTinyTheme,
} from '@/design-system';
import { haptics } from '@/lib/haptics';
import type { ActivityType } from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';

const ACTIVITY_OPTIONS: {
  type: ActivityType;
  defaultTitle: string;
  color: string;
  Icon: React.ComponentType<any>;
}[] = [
  { type: 'meal', defaultTitle: 'Lunch / Bottle', color: Accents.coral, Icon: Utensils },
  { type: 'nap', defaultTitle: 'Afternoon Nap', color: Accents.violet, Icon: Moon },
  { type: 'diaper', defaultTitle: 'Diaper Check', color: Accents.aqua, Icon: Baby },
  { type: 'potty', defaultTitle: 'Potty Success', color: Accents.aquaBright, Icon: Baby },
  { type: 'mood', defaultTitle: 'Happy & Engaged', color: Accents.sun, Icon: HeartHandshake },
  { type: 'activity', defaultTitle: 'Sensory Studio', color: Accents.mint, Icon: Palette },
  { type: 'medication', defaultTitle: 'Medication Administered', color: Accents.violet, Icon: Pill },
  { type: 'incident', defaultTitle: 'Minor Incident Report', color: Accents.danger, Icon: AlertCircle },
];

export default function TeacherLogScreen() {
  const { t } = useTranslation();
  const { tokens } = useTinyTheme();

  const classrooms = useAppStore((s) => s.classrooms);
  const children = useAppStore((s) => s.children);
  const activeClassroomId = useAppStore((s) => s.activeClassroomId);
  const addActivityLog = useAppStore((s) => s.addActivityLog);
  const sendEndOfDayReports = useAppStore((s) => s.sendEndOfDayReports);

  const room = classrooms.find((c) => c.id === activeClassroomId) ?? classrooms[0];
  const roomChildren = useMemo(
    () => children.filter((c) => c.classroomId === room?.id),
    [children, room?.id]
  );

  const [selectedIds, setSelectedIds] = useState<string[]>(
    roomChildren[0] ? [roomChildren[0].id] : []
  );
  const [selectedType, setSelectedType] = useState<ActivityType>('meal');
  const [title, setTitle] = useState('Lunch · 100% Eaten');
  const [notes, setNotes] = useState('');
  const [mediaUri, setMediaUri] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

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
      Alert.alert('Select Children', 'Tap at least one child bubble to log this activity.');
      return;
    }
    haptics.success();
    addActivityLog({
      childIds: selectedIds,
      type: selectedType,
      title: title.trim() || selectedType,
      notes: notes.trim() || undefined,
      mediaUri,
      requiresParentAck: selectedType === 'incident',
    });
    setFeedback(t('teacher.batchLogSuccess', { count: selectedIds.length }));
    setNotes('');
    setMediaUri(null);
    setTimeout(() => setFeedback(null), 2600);
  };

  const handleEod = () => {
    if (!room) return;
    haptics.success();
    const sentCount = sendEndOfDayReports(room.id);
    Alert.alert('End-of-Day Reports Sent', `Delivered live summaries for ${sentCount} children.`);
  };

  return (
    <ScreenShell title={t('teacher.oneTapLog')} subtitle={room?.name}>
      {/* Batch Child Picker */}
      <GlassCard>
        <View style={styles.batchHeader}>
          <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
            {t('teacher.batchSelect', { count: selectedIds.length })}
          </Text>
          <Pressable onPress={selectAll} hitSlop={8}>
            <Text style={[styles.selectAll, { color: Accents.aqua }]}>Select All</Text>
          </Pressable>
        </View>
        <HorizontalChipRow
          data={roomChildren}
          keyExtractor={(child) => child.id}
          selectedKeys={selectedIds}
          accessibilityLabel="Child batch selector"
          renderChip={(child) => {
            const active = selectedIds.includes(child.id);
            return (
              <Pressable
                onPress={() => toggleChild(child.id)}
                style={[
                  styles.childChip,
                  {
                    backgroundColor: active ? Accents.coral : tokens.glassFill,
                    borderColor: active ? Accents.coral : tokens.specularStart,
                  },
                ]}
              >
                {active ? <Check size={13} color="#FFF" /> : null}
                <Text
                  style={[
                    styles.childChipText,
                    { color: active ? '#FFF' : tokens.textPrimary },
                  ]}
                >
                  {child.firstName}
                </Text>
              </Pressable>
            );
          }}
        />
      </GlassCard>

      {/* Activity Type Grid */}
      <View style={styles.typeGrid}>
        {ACTIVITY_OPTIONS.map(({ type, defaultTitle, color, Icon }) => {
          const active = selectedType === type;
          return (
            <Pressable
              key={type}
              onPress={() => {
                haptics.selection();
                setSelectedType(type);
                setTitle(defaultTitle);
              }}
              style={[
                styles.typeTile,
                {
                  backgroundColor: active ? `${color}28` : tokens.glassFillElevated,
                  borderColor: active ? color : tokens.specularStart,
                },
              ]}
            >
              <Icon size={20} color={color} />
              <Text style={[styles.typeText, { color: tokens.textPrimary }]}>
                {t(`teacher.types.${type}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Details + Media */}
      <GlassCard elevated style={styles.formCard}>
        <GlassInput label="Headline" value={title} onChangeText={setTitle} />
        <GlassInput
          label="Teacher Notes"
          value={notes}
          onChangeText={setNotes}
          multiline
          placeholder="Ate all berries, loved reading butterfly book…"
        />

        {mediaUri ? (
          <Image source={{ uri: mediaUri }} style={styles.previewImg} />
        ) : null}

        <View style={styles.btnRow}>
          <GlassButton
            label={t('teacher.addPhoto')}
            variant="glass"
            icon={<Camera size={16} color={tokens.textPrimary} />}
            onPress={pickPhoto}
          />
          <GlassButton
            label={t('common.save')}
            onPress={submitLog}
            style={styles.flex}
          />
        </View>

        {feedback ? <Text style={styles.feedbackText}>{feedback}</Text> : null}
      </GlassCard>

      <GlassButton
        label={t('teacher.generateEod')}
        variant="aqua"
        icon={<Sparkles size={16} color="#FFF" />}
        onPress={handleEod}
      />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  batchHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionTitle: {
    fontFamily: FontFamilies.bold,
    fontSize: 15,
  },
  selectAll: {
    fontFamily: FontFamilies.bold,
    fontSize: 13,
  },
  childChip: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  childChipText: {
    fontFamily: FontFamilies.semibold,
    fontSize: 13,
  },
  typeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  typeTile: {
    width: '23%',
    minWidth: 76,
    flexGrow: 1,
    minHeight: 68,
    borderRadius: 20,
    borderWidth: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
  },
  typeText: {
    fontFamily: FontFamilies.semibold,
    fontSize: 12,
  },
  formCard: {
    gap: 12,
  },
  previewImg: {
    width: '100%',
    height: 140,
    borderRadius: 16,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  feedbackText: {
    color: Accents.mint,
    fontFamily: FontFamilies.bold,
    fontSize: 13,
    textAlign: 'center',
  },
});

