import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  FlatList,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { dbService, TestQuestion, Lesson } from '@/services/database';
import { Ionicons } from '@expo/vector-icons';

export default function TestScreen() {
  const params = useLocalSearchParams();
  const router = useRouter();
  const lessonId = params.lessonId ? parseInt(params.lessonId as string) : null;

  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [lessonsWithCount, setLessonsWithCount] = useState<Array<Lesson & { cardCount: number }>>([]);
  const [selectedLessonId, setSelectedLessonId] = useState<number | null>(lessonId);
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [questions, setQuestions] = useState<TestQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [showResult, setShowResult] = useState(false);
  const [showLessonSelection, setShowLessonSelection] = useState(!lessonId);

  useEffect(() => {
    loadLessons();
    if (lessonId) {
      loadTestData(lessonId);
    }
  }, [lessonId]);

  const loadLessons = async () => {
    const allLessons = await dbService.getAllLessons();
    setLessons(allLessons);
    
    // Load card count for each lesson
    const lessonsWithCardCount = await Promise.all(
      allLessons.map(async (lesson) => {
        const flashcards = await dbService.getFlashcardsByLessonId(lesson.id);
        return {
          ...lesson,
          cardCount: flashcards.length,
        };
      })
    );
    setLessonsWithCount(lessonsWithCardCount);
  };

  const loadData = async () => {
    if (!selectedLessonId) {
      return;
    }
    await loadTestData(selectedLessonId);
  };

  const handleLessonSelect = async (id: number) => {
    setSelectedLessonId(id);
    setShowLessonSelection(false);
    await loadTestData(id);
  };

  const loadTestData = async (id: number) => {
    try {
      const lessonData = await dbService.getLessonById(id);
      const testQuestions = await dbService.getTestQuestionsByLessonId(id);

      if (lessonData) {
        setLesson(lessonData);
        setQuestions(testQuestions);
        // Reset test state
        setCurrentIndex(0);
        setSelectedAnswer(null);
        setAnswers({});
        setShowResult(false);
      }
    } catch (error) {
      console.error('Error loading test data:', error);
    }
  };

  const handleAnswerSelect = (answer: string) => {
    setSelectedAnswer(answer);
    setAnswers({ ...answers, [currentIndex]: answer });
  };

  const handleSubmit = () => {
    if (!selectedAnswer) return;

    const newAnswers = { ...answers, [currentIndex]: selectedAnswer };
    setAnswers(newAnswers);

    if (currentIndex < questions.length - 1) {
      setCurrentIndex(currentIndex + 1);
      setSelectedAnswer(newAnswers[currentIndex + 1] || null);
    } else {
      // Test completed
      calculateScore(newAnswers);
    }
  };

  const calculateScore = async (finalAnswers: Record<number, string>) => {
    let correct = 0;
    questions.forEach((q, index) => {
      if (finalAnswers[index] === q.correctAnswer) {
        correct++;
      }
    });

    const score = Math.round((correct / questions.length) * 100);
    
    if (lesson) {
      await dbService.saveTestResult(lesson.id, correct, questions.length);
    }

    setShowResult(true);
    // Navigate to results or show modal
    setTimeout(() => {
      router.push(`/(tabs)/progress`);
    }, 2000);
  };

  const getDifficultyColor = (difficulty: string) => {
    switch (difficulty) {
      case 'Beginner':
        return { bg: '#E8F5E9', text: '#2E7D32' };
      case 'Intermediate':
        return { bg: '#FFF3E0', text: '#E65100' };
      case 'Advanced':
        return { bg: '#FFEBEE', text: '#C62828' };
      default:
        return { bg: '#E8F5E9', text: '#2E7D32' };
    }
  };

  // Show lesson selection if no lesson is selected or user wants to change
  if (showLessonSelection || !selectedLessonId) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.appTitle}>English Master</Text>
          <Text style={styles.subtitle}>Learn English with flashcards & tests</Text>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Select a Lesson to Test</Text>
          <Text style={styles.sectionSubtitle}>Choose a lesson to start your test</Text>
        </View>

        <FlatList
          data={lessonsWithCount}
          keyExtractor={(item) => item.id.toString()}
          contentContainerStyle={styles.lessonsList}
          renderItem={({ item }) => {
            const difficultyColors = getDifficultyColor(item.difficulty);
            return (
              <TouchableOpacity
                style={styles.lessonCard}
                onPress={() => handleLessonSelect(item.id)}
              >
                <View style={styles.lessonCardHeader}>
                  <View style={[styles.lessonIconContainer, { backgroundColor: item.iconColor + '20' }]}>
                    <Text style={styles.lessonIcon}>{item.icon}</Text>
                  </View>
                  <View style={styles.lessonInfo}>
                    <Text style={styles.lessonTitle}>{item.title}</Text>
                    <Text style={styles.lessonCategory}>{item.category}</Text>
                    <Text style={styles.cardCount}>{item.cardCount} flashcards</Text>
                  </View>
                  <View style={[styles.difficultyBadge, { backgroundColor: difficultyColors.bg }]}>
                    <Text style={[styles.difficultyText, { color: difficultyColors.text }]}>
                      {item.difficulty}
                    </Text>
                  </View>
                </View>
                <View style={styles.lessonCardFooter}>
                  <Ionicons name="arrow-forward" size={20} color="#0a7ea4" />
                </View>
              </TouchableOpacity>
            );
          }}
        />
      </View>
    );
  }

  if (!lesson || questions.length === 0) {
    return (
      <View style={styles.container}>
        <Text style={styles.loadingText}>Loading...</Text>
      </View>
    );
  }

  const currentQuestion = questions[currentIndex];
  const progressPercentage = ((currentIndex + 1) / questions.length) * 100;
  const options = Array.isArray(currentQuestion.options)
    ? currentQuestion.options
    : [];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.appTitle}>English Master</Text>
        <Text style={styles.subtitle}>Learn English with flashcards & tests</Text>
      </View>

      {/* Test Info */}
      <View style={styles.testInfo}>
        <View style={styles.testHeader}>
          <Text style={styles.testIcon}>{lesson.icon}</Text>
          <Text style={styles.testTitle}>{lesson.title} Test</Text>
          <TouchableOpacity
            style={styles.changeLessonButton}
            onPress={() => {
              setShowLessonSelection(true);
              setSelectedLessonId(null);
            }}
          >
            <Ionicons name="swap-horizontal" size={20} color="#0a7ea4" />
          </TouchableOpacity>
        </View>
        <View style={styles.progressContainer}>
          <View style={styles.progressBar}>
            <View style={[styles.progressFill, { width: `${progressPercentage}%` }]} />
          </View>
          <Text style={styles.progressText}>{currentIndex + 1}/{questions.length}</Text>
        </View>
      </View>

      {/* Question Card */}
      <View style={styles.questionCard}>
        <Text style={styles.questionLabel}>What is the definition of:</Text>
        <Text style={styles.questionWord}>{currentQuestion.word}</Text>

        <View style={styles.optionsContainer}>
          {options.map((option, index) => {
            const isSelected = selectedAnswer === option;
            return (
              <TouchableOpacity
                key={index}
                style={[
                  styles.optionButton,
                  isSelected && styles.optionButtonSelected,
                ]}
                onPress={() => handleAnswerSelect(option)}
              >
                <Text
                  style={[
                    styles.optionText,
                    isSelected && styles.optionTextSelected,
                  ]}
                >
                  {option}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <TouchableOpacity
          style={[
            styles.submitButton,
            !selectedAnswer && styles.submitButtonDisabled,
          ]}
          onPress={handleSubmit}
          disabled={!selectedAnswer}
        >
          <Text style={styles.submitButtonText}>
            {currentIndex < questions.length - 1 ? 'Next Question' : 'Submit Answer'}
          </Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  contentContainer: {
    paddingBottom: 100,
  },
  loadingText: {
    textAlign: 'center',
    marginTop: 50,
    fontSize: 16,
    color: '#666',
  },
  header: {
    padding: 20,
    paddingTop: 60,
  },
  appTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#0a7ea4',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    color: '#666',
  },
  testInfo: {
    paddingHorizontal: 20,
    marginBottom: 20,
  },
  testHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  testIcon: {
    fontSize: 24,
    marginRight: 12,
  },
  testTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  progressContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  progressBar: {
    flex: 1,
    height: 8,
    backgroundColor: '#e0e0e0',
    borderRadius: 4,
    marginRight: 12,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#0a7ea4',
    borderRadius: 4,
  },
  progressText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0a7ea4',
    minWidth: 50,
  },
  questionCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 24,
    marginHorizontal: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 5,
    borderWidth: 1,
    borderColor: '#f0f0f0',
  },
  questionLabel: {
    fontSize: 14,
    color: '#666',
    marginBottom: 16,
  },
  questionWord: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 32,
  },
  optionsContainer: {
    marginBottom: 24,
  },
  optionButton: {
    backgroundColor: '#f5f5f5',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  optionButtonSelected: {
    backgroundColor: '#E3F2FD',
    borderColor: '#0a7ea4',
  },
  optionText: {
    fontSize: 16,
    color: '#333',
  },
  optionTextSelected: {
    color: '#0a7ea4',
    fontWeight: '600',
  },
  submitButton: {
    backgroundColor: '#0a7ea4',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
  },
  submitButtonDisabled: {
    backgroundColor: '#ccc',
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  sectionHeader: {
    paddingHorizontal: 20,
    marginBottom: 16,
    marginTop: 8,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 4,
  },
  sectionSubtitle: {
    fontSize: 14,
    color: '#666',
  },
  lessonsList: {
    paddingHorizontal: 20,
    paddingBottom: 100,
  },
  lessonCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    borderWidth: 1,
    borderColor: '#f0f0f0',
  },
  lessonCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  lessonIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  lessonIcon: {
    fontSize: 24,
  },
  lessonInfo: {
    flex: 1,
  },
  lessonTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 4,
  },
  lessonCategory: {
    fontSize: 14,
    color: '#666',
  },
  cardCount: {
    fontSize: 12,
    color: '#999',
    marginTop: 4,
  },
  difficultyBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  difficultyText: {
    fontSize: 12,
    fontWeight: '600',
  },
  lessonCardFooter: {
    alignItems: 'flex-end',
  },
  changeLessonButton: {
    padding: 8,
    marginLeft: 12,
  },
});

