import React, { useEffect, useState } from 'react';
import { Modal, View, Text, StyleSheet, Pressable, KeyboardAvoidingView, Platform } from 'react-native';
import { useMonetTheme } from '../theme/useMonetTheme';
import { useFontScale, useSettings } from '../storage/settings';
import { InputRow, PrimaryButton } from './ui';

/** Lets the user set the project / site and a note stamped on the next photos. */
export function NoteSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const t = useMonetTheme();
  const fs = useFontScale();
  const { settings, update } = useSettings();
  const [project, setProject] = useState(settings.project);
  const [note, setNote] = useState(settings.note);

  useEffect(() => {
    if (visible) {
      setProject(settings.project);
      setNote(settings.note);
    }
  }, [visible, settings.project, settings.note]);

  const save = () => {
    update({ project: project.trim(), note: note.trim() });
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <Pressable style={[styles.flex, { backgroundColor: t.scrim }]} onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: t.background }]}>
          <View style={[styles.handle, { backgroundColor: t.outline }]} />
          <Text style={[styles.title, { color: t.onBackground, fontSize: fs(22) }]}>Project & note</Text>
          <Text style={[styles.sub, { color: t.onSurfaceVariant, fontSize: fs(14) }]}>
            Printed on every photo you take until you change it. Useful for site name, case number or work order.
          </Text>
          <View style={[styles.card, { backgroundColor: t.surface, borderColor: t.outlineVariant }]}>
            <InputRow
              icon="briefcase-outline"
              label="Project / site / case no."
              placeholder="e.g. NH-48 Bridge Inspection"
              value={project}
              onChangeText={setProject}
              maxLength={80}
              returnKeyType="next"
            />
            <InputRow
              icon="create-outline"
              label="Note"
              placeholder="e.g. Pillar 12, crack observed"
              value={note}
              onChangeText={setNote}
              maxLength={140}
              last
              returnKeyType="done"
              onSubmitEditing={save}
            />
          </View>
          <View style={styles.actions}>
            <View style={styles.flex}>
              <PrimaryButton label="Clear" variant="tonal" onPress={() => { setProject(''); setNote(''); }} />
            </View>
            <View style={styles.flex}>
              <PrimaryButton label="Save" icon="checkmark" onPress={save} />
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, paddingBottom: Platform.OS === 'ios' ? 40 : 24 },
  handle: { width: 44, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 14 },
  title: { fontWeight: '800' },
  sub: { marginTop: 6, marginBottom: 16, lineHeight: 20 },
  card: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  actions: { flexDirection: 'row', gap: 12, marginTop: 18 },
});
