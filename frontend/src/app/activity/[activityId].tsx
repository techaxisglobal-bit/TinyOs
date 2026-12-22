import { useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Check, Clock, Sparkles, X } from 'lucide-react-native';
import React, { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  BouncingCheckmark,
  CloudBadge,
  CloudChip,
  CloudProgressBar,
  ConfettiOverlay,
  FontFamilies,
  GlassButton,
  GlassCard,
  getSafeTopInset,
  useTheme,
} from '@/design-system';
import { safeBack } from '@/lib/auth/navigation';
import { canAccessChild } from '@/lib/auth/rbac';
import { haptics } from '@/lib/haptics';
import { useAppStore } from '@/stores/appStore';
import { useToastStore } from '@/stores/toastStore';

export default function InteractiveActivityScreen() {
  const { activityId } = useLocalSearchParams<{ activityId: string }>();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();

  const currentUser = useAppStore((s) => s.currentUser);
  const learningActivities = useAppStore((s) => s.learningActivities);
  const children = useAppStore((s) => s.children);
  const activeChildId = useAppStore((s) => s.activeChildId);
  const completeLearningActivity = useAppStore((s) => s.completeLearningActivity);

  const visibleChildren = children.filter((c) => canAccessChild(currentUser, c));
  const activity = learningActivities.find((a) => a.id === activityId) ?? learningActivities[0];
  const child = visibleChildren.find((c) => c.id === activeChildId) ?? visibleChildren[0];

  const [stepIndex, setStepIndex] = useState(0);
  const [completed, setCompleted] = useState(false);

  if (!activity) return null;

  const totalSteps = activity.steps.length;
  const currentStep = activity.steps[Math.min(stepIndex, totalSteps - 1)];
  const progress = completed ? 1 : (stepIndex + 1) / Math.max(1, totalSteps);

  const advanceOrFinish = () => {
    haptics.success();
    if (stepIndex + 1 < totalSteps) {
      setStepIndex((prev) => prev + 1);
    } else {
      if (child) {
        completeLearningActivity(activity.id, child.id);
      }
      setCompleted(true);
      useToastStore.getState().show({
        title: `${child?.firstName ?? 'Child'} earned a Lavender Star!`,
        message: `${activity.title} added to your progress portfolio.`,
        tone: 'blush',
      });
    }
  };

  return (
    <View style={[styles.flex, { backgroundColor: colors.background, paddingTop: getSafeTopInset(insets.top) }]}>
      <StatusBar style="auto" />
      <ConfettiOverlay active={completed} />

      <ScrollView
        style={{ backgroundColor: colors.background }}
        keyboardShouldPersistTaps="handled"
        bounces={Platform.OS === 'ios'}
        overScrollMode="auto"
        contentContainerStyle={[
          styles.container,
          {
            backgroundColor: colors.background,
            paddingTop: 12,
            paddingBottom: Math.max(insets.bottom, 16) + 28,
            paddingLeft: Math.max(20, insets.left + 12),
            paddingRight: Math.max(20, insets.right + 12),
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.inner}>
          <View style={styles.header}>
            <View style={styles.badges}>
              <CloudBadge label={activity.category.toUpperCase()} tone="violet" />
              <CloudBadge label={activity.difficulty} tone="lavender" />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close activity"
              onPress={() => safeBack()}
              style={[styles.closeBtn, { backgroundColor: colors.chipBg }]}
            >
              <X size={20} color={colors.textPrimary} />
            </Pressable>
          </View>

          <Text style={[styles.title, { color: colors.textPrimary }]}>{activity.title}</Text>
          <View style={styles.metaRow}>
            <Clock size={14} color={colors.textSecondary} />
            <Text style={[styles.metaText, { color: colors.textSecondary }]}>
              {activity.durationMinutes} min · Guiding {child?.firstName ?? 'Learner'}
            </Text>
          </View>

          <CloudProgressBar
            progress={progress}
            fillColor={completed ? colors.brandPink : colors.brandPrimary}
          />

          {completed ? (
            <GlassCard elevated tintColor={colors.surfaceTintedBlush} style={styles.celebrateCard}>
              <BouncingCheckmark size={66} />
              <Text style={[styles.celebrateTitle, { color: colors.tintedBlushText }]}>
                Wonderful job together!
              </Text>
              <Text style={[styles.celebrateSub, { color: colors.tintedBlushMuted }]}>
                {child?.firstName} finished “{activity.title}”. Skill points updated in {activity.category.toUpperCase()} and added to today’s cloud story.
              </Text>
              <View style={styles.chipsWrap}>
                <CloudChip label={`+${activity.durationMinutes} Learning Min`} tone="blush" />
                <CloudChip label="+4% Skill Growth" tone="lavender" />
              </View>
              <GlassButton
                label="Back to Activities"
                variant="primary"
                onPress={() => safeBack()}
                style={styles.fullBtn}
              />
            </GlassCard>
          ) : (
            <>
              <GlassCard elevated style={styles.stepCard}>
                <View style={styles.stepTop}>
                  <CloudBadge label={`Step ${stepIndex + 1} of ${totalSteps}`} tone="blush" dot />
                  <Sparkles size={18} color={colors.brandPrimaryText} />
                </View>
                <Text style={[styles.stepPrompt, { color: colors.textPrimary }]}>
                  {currentStep.prompt}
                </Text>
                <View style={[styles.hintBox, { backgroundColor: colors.chipBg }]}>
                  <Text style={[styles.hintLabel, { color: colors.textPrimary }]}>
                    Warm Prompt Idea:
                  </Text>
                  <Text style={[styles.hintBody, { color: colors.textSecondary }]}>
                    {currentStep.hint}
                  </Text>
                </View>
              </GlassCard>

              <GlassCard style={styles.materialsCard}>
                <Text style={[styles.materialsTitle, { color: colors.textPrimary }]}>
                  Gentle Materials
                </Text>
                <View style={styles.chipsWrap}>
                  {activity.materials.map((m) => (
                    <CloudChip key={m} label={m} />
                  ))}
                </View>
              </GlassCard>

              <View style={styles.actionsRow}>
                {stepIndex > 0 ? (
                  <GlassButton
                    label="Previous"
                    variant="secondary"
                    onPress={() => setStepIndex((i) => Math.max(0, i - 1))}
                    style={styles.flexBtn}
                  />
                ) : null}
                <GlassButton
                  label={
                    stepIndex + 1 === totalSteps
                      ? 'Complete Activity'
                      : currentStep.completedLabel
                  }
                  variant="primary"
                  icon={<Check size={16} color={colors.textOnViolet} />}
                  onPress={advanceOrFinish}
                  style={styles.flexBtn}
                />
              </View>
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flexGrow: 1 },
  inner: { width: '100%', maxWidth: 660, alignSelf: 'center', gap: 16 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  badges: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontFamily: FontFamilies.bold, fontSize: 26, lineHeight: 34 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaText: { fontFamily: FontFamilies.medium, fontSize: 13 },
  stepCard: { gap: 14 },
  stepTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepPrompt: { fontFamily: FontFamilies.bold, fontSize: 20, lineHeight: 28 },
  hintBox: { borderRadius: 16, padding: 14, gap: 4 },
  hintLabel: { fontFamily: FontFamilies.bold, fontSize: 12 },
  hintBody: { fontFamily: FontFamilies.regular, fontSize: 14, lineHeight: 20 },
  materialsCard: { gap: 10 },
  materialsTitle: { fontFamily: FontFamilies.bold, fontSize: 14 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  actionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 },
  flexBtn: { flexGrow: 1, minWidth: 140 },
  celebrateCard: { alignItems: 'center', gap: 14, paddingVertical: 12 },
  celebrateTitle: {
    fontFamily: FontFamilies.bold,
    fontSize: 24,
    textAlign: 'center',
  },
  celebrateSub: {
    fontFamily: FontFamilies.regular,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
  },
  fullBtn: { width: '100%' },
});
