import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { dbService } from '@/services/database';
import { Ionicons } from '@expo/vector-icons';

interface FlashcardForm {
  word: string;
  phonetic: string;
  definition: string;
  example: string;
}

export default function CreateLessonScreen() {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [difficulty, setDifficulty] = useState<'Beginner' | 'Intermediate' | 'Advanced'>('Beginner');
  const [icon, setIcon] = useState('📚');
  const [flashcards, setFlashcards] = useState<FlashcardForm[]>([
    { word: '', phonetic: '', definition: '', example: '' },
  ]);
  const [loading, setLoading] = useState(false);

  const iconOptions = ['📚', '💬', '💼', '✈️', '🍽️', '🏠', '🎓', '⚽', '🎵', '🎨'];

  const addFlashcard = () => {
    setFlashcards([...flashcards, { word: '', phonetic: '', definition: '', example: '' }]);
  };

  const removeFlashcard = (index: number) => {
    if (flashcards.length > 1) {
      setFlashcards(flashcards.filter((_, i) => i !== index));
    }
  };

  const updateFlashcard = (index: number, field: keyof FlashcardForm, value: string) => {
    const updated = [...flashcards];
    updated[index] = { ...updated[index], [field]: value };
    setFlashcards(updated);
  };

  const handleSave = async () => {
    // Validation
    if (!title.trim()) {
      Alert.alert('Error', 'Please enter a lesson title');
      return;
    }
    if (!category.trim()) {
      Alert.alert('Error', 'Please enter a category');
      return;
    }

    const validFlashcards = flashcards.filter(
      (card) => card.word.trim() && card.definition.trim()
    );

    if (validFlashcards.length === 0) {
      Alert.alert('Error', 'Please add at least one flashcard');
      return;
    }

    setLoading(true);
    try {
      // Create lesson
      const lessonId = await dbService.createLesson({
        title: title.trim(),
        category: category.trim(),
        difficulty,
        icon,
        iconColor: '#0a7ea4',
      });

      // Add flashcards
      for (let i = 0; i < validFlashcards.length; i++) {
        const card = validFlashcards[i];
        await dbService.createFlashcard({
          lessonId,
          word: card.word.trim(),
          phonetic: card.phonetic.trim() || '',
          definition: card.definition.trim(),
          example: card.example.trim() || null,
          order: i + 1,
        });
      }

      // Initialize progress - will be created automatically by updateProgress
      const flashcards = await dbService.getFlashcardsByLessonId(lessonId);
      await dbService.updateProgress(lessonId, 0, 0);

      Alert.alert('Success', 'Lesson created successfully!', [
        {
          text: 'OK',
          onPress: () => {
            router.back();
          },
        },
      ]);
    } catch (error) {
      console.error('Error creating lesson:', error);
      Alert.alert('Error', `Failed to create lesson: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#333" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Create New Lesson</Text>
        <View style={styles.placeholder} />
      </View>

      <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
        {/* Lesson Info */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Lesson Information</Text>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Title *</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter lesson title"
              value={title}
              onChangeText={setTitle}
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Category *</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g., Speaking, Travel, Business"
              value={category}
              onChangeText={setCategory}
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Difficulty</Text>
            <View style={styles.difficultyButtons}>
              {(['Beginner', 'Intermediate', 'Advanced'] as const).map((level) => (
                <TouchableOpacity
                  key={level}
                  style={[
                    styles.difficultyButton,
                    difficulty === level && styles.difficultyButtonActive,
                  ]}
                  onPress={() => setDifficulty(level)}
                >
                  <Text
                    style={[
                      styles.difficultyButtonText,
                      difficulty === level && styles.difficultyButtonTextActive,
                    ]}
                  >
                    {level}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Icon</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.iconScroll}>
              {iconOptions.map((emoji) => (
                <TouchableOpacity
                  key={emoji}
                  style={[styles.iconOption, icon === emoji && styles.iconOptionActive]}
                  onPress={() => setIcon(emoji)}
                >
                  <Text style={styles.iconText}>{emoji}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>

        {/* Flashcards */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Flashcards</Text>
            <TouchableOpacity style={styles.addButton} onPress={addFlashcard}>
              <Ionicons name="add" size={20} color="#0a7ea4" />
              <Text style={styles.addButtonText}>Add Card</Text>
            </TouchableOpacity>
          </View>

          {flashcards.map((card, index) => (
            <View key={index} style={styles.flashcardForm}>
              <View style={styles.flashcardHeader}>
                <Text style={styles.flashcardNumber}>Card {index + 1}</Text>
                {flashcards.length > 1 && (
                  <TouchableOpacity
                    onPress={() => removeFlashcard(index)}
                    style={styles.removeButton}
                  >
                    <Ionicons name="trash-outline" size={20} color="#d32f2f" />
                  </TouchableOpacity>
                )}
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Word *</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Enter word"
                  value={card.word}
                  onChangeText={(value) => updateFlashcard(index, 'word', value)}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Phonetic</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g., /hə-ˈlō/"
                  value={card.phonetic}
                  onChangeText={(value) => updateFlashcard(index, 'phonetic', value)}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Definition *</Text>
                <TextInput
                  style={[styles.input, styles.textArea]}
                  placeholder="Enter definition"
                  value={card.definition}
                  onChangeText={(value) => updateFlashcard(index, 'definition', value)}
                  multiline
                  numberOfLines={3}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Example</Text>
                <TextInput
                  style={[styles.input, styles.textArea]}
                  placeholder="Enter example sentence"
                  value={card.example}
                  onChangeText={(value) => updateFlashcard(index, 'example', value)}
                  multiline
                  numberOfLines={2}
                />
              </View>
            </View>
          ))}
        </View>

        <TouchableOpacity
          style={[styles.saveButton, loading && styles.saveButtonDisabled]}
          onPress={handleSave}
          disabled={loading}
        >
          <Text style={styles.saveButtonText}>
            {loading ? 'Creating...' : 'Create Lesson'}
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 20,
    paddingTop: 60,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  backButton: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
  },
  placeholder: {
    width: 32,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  section: {
    marginBottom: 32,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 16,
  },
  inputGroup: {
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    backgroundColor: '#fff',
  },
  textArea: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  difficultyButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  difficultyButton: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    backgroundColor: '#fff',
    alignItems: 'center',
  },
  difficultyButtonActive: {
    backgroundColor: '#0a7ea4',
    borderColor: '#0a7ea4',
  },
  difficultyButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
  },
  difficultyButtonTextActive: {
    color: '#fff',
  },
  iconScroll: {
    marginTop: 8,
  },
  iconOption: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#f5f5f5',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  iconOptionActive: {
    borderColor: '#0a7ea4',
    backgroundColor: '#E3F2FD',
  },
  iconText: {
    fontSize: 24,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#0a7ea4',
    gap: 4,
  },
  addButtonText: {
    color: '#0a7ea4',
    fontSize: 14,
    fontWeight: '600',
  },
  flashcardForm: {
    backgroundColor: '#f9f9f9',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  flashcardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  flashcardNumber: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
  removeButton: {
    padding: 4,
  },
  saveButton: {
    backgroundColor: '#0a7ea4',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 16,
  },
  saveButtonDisabled: {
    opacity: 0.6,
  },
  saveButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
});

