import AnimatedLessonCard from '@/components/AnimatedLessonCard';
import { dbService, Lesson, UserProgress, TestQuestion } from '@/services/database';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
    Alert,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  withSequence,
} from 'react-native-reanimated';

interface LessonWithProgress extends Lesson {
  progress?: UserProgress;
  cardCount: number;
  studiedCount: number;
  testResult?: { score: number; totalQuestions: number } | null;
}

interface GroupedLessons {
  [category: string]: {
    [difficulty: string]: LessonWithProgress[];
  };
}

export default function LessonsScreen() {
  const router = useRouter();
  const [lessons, setLessons] = useState<LessonWithProgress[]>([]);
  const [groupedLessons, setGroupedLessons] = useState<GroupedLessons>({});
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set());
  const [selectedCategory, setSelectedCategory] = useState<string>('TOEIC'); // Default to TOEIC
  
  // Test view states
  const [showTestView, setShowTestView] = useState(false);
  const [selectedTestLessonId, setSelectedTestLessonId] = useState<number | null>(null);
  const [testLesson, setTestLesson] = useState<Lesson | null>(null);
  const [testQuestions, setTestQuestions] = useState<(Omit<TestQuestion, 'id' | 'lessonId' | 'options'> & { options: string[] })[]>([]);
  const [testCurrentIndex, setTestCurrentIndex] = useState(0);
  const [testSelectedAnswer, setTestSelectedAnswer] = useState<string | null>(null);
  const [testAnswers, setTestAnswers] = useState<Record<number, string>>({});
  const [testShowResult, setTestShowResult] = useState(false);
  const [testShowAnswerFeedback, setTestShowAnswerFeedback] = useState(false);
  const [testIsAnswerCorrect, setTestIsAnswerCorrect] = useState(false);
  const [testResult, setTestResult] = useState<{ correct: number; incorrect: number; total: number } | null>(null);
  
  // Test animations
  const questionCardOpacity = useSharedValue(1);
  const questionCardTranslateX = useSharedValue(0);
  const feedbackScale = useSharedValue(0);
  const feedbackOpacity = useSharedValue(0);
  const progressWidth = useSharedValue(0);
  const resultScale = useSharedValue(0);
  const resultOpacity = useSharedValue(0);
  
  const questionCardAnimatedStyle = useAnimatedStyle(() => ({
    opacity: questionCardOpacity.value,
    transform: [{ translateX: questionCardTranslateX.value }],
  }));
  
  const feedbackAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: feedbackScale.value }],
    opacity: feedbackOpacity.value,
  }));
  
  const progressBarAnimatedStyle = useAnimatedStyle(() => ({
    width: `${progressWidth.value}%`,
  }));
  
  const resultAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: resultScale.value }],
    opacity: resultOpacity.value,
  }));

  const loadLessons = useCallback(async () => {
    try {
      // Ensure database is initialized and IELTS lessons are added if needed
      await dbService.init();
      
      const allLessons = await dbService.getAllLessons();
      const allProgress = await dbService.getAllUserProgress();
      
      const lessonsWithProgress = await Promise.all(
        allLessons.map(async (lesson) => {
          const flashcards = await dbService.getFlashcardsByLessonId(lesson.id);
          const progress = allProgress.find((p) => p.lessonId === lesson.id);
          const studiedCount = await dbService.getStudiedFlashcardsCount(lesson.id);
          const testResults = await dbService.getTestResults(lesson.id);
          const latestTestResult = testResults.length > 0 ? testResults[0] : null;
          console.log(`[Lessons] Lesson "${lesson.title}": ${studiedCount}/${flashcards.length} studied`);
          return {
            ...lesson,
            progress,
            cardCount: flashcards.length,
            studiedCount,
            testResult: latestTestResult ? { score: latestTestResult.score, totalQuestions: latestTestResult.totalQuestions } : null,
          };
        })
      );
      
      console.log(`[Lessons] Loaded ${lessonsWithProgress.length} lessons with progress`);

      setLessons(lessonsWithProgress);
      groupLessonsByCategoryAndDifficulty(lessonsWithProgress);
    } catch (error) {
      console.error('Error loading lessons:', error);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      console.log('Lessons tab focused, reloading lessons...');
      if (!showTestView) {
        loadLessons();
      }
    }, [loadLessons, showTestView])
  );

  useEffect(() => {
    if (testQuestions.length > 0) {
      const newProgress = ((testCurrentIndex + 1) / testQuestions.length) * 100;
      progressWidth.value = withSpring(newProgress, { damping: 20, stiffness: 200 });
    }
  }, [testCurrentIndex, testQuestions.length]);

  const loadTestData = async (id: number) => {
    try {
      await dbService.init();
      const lessonData = await dbService.getLessonById(id);
      const questions = await dbService.getTestQuestionsForStudiedFlashcards(id);
      
      console.log(`Loaded ${questions.length} test questions for lesson ${id}`);

      if (lessonData) {
        setTestLesson(lessonData);
        setTestQuestions(questions);
        setTestCurrentIndex(0);
        setTestSelectedAnswer(null);
        setTestAnswers({});
        setTestShowResult(false);
        setTestShowAnswerFeedback(false);
        questionCardOpacity.value = 1;
        questionCardTranslateX.value = 0;
        feedbackScale.value = 0;
        feedbackOpacity.value = 0;
        progressWidth.value = 0;
      }
    } catch (error) {
      console.error('Error loading test data:', error);
    }
  };

  const handleTestAnswerSelect = (answer: string) => {
    if (testShowAnswerFeedback) return;
    
    setTestSelectedAnswer(answer);
    setTestAnswers({ ...testAnswers, [testCurrentIndex]: answer });
    
    const currentQuestion = testQuestions[testCurrentIndex];
    const isCorrect = answer === currentQuestion.correctAnswer;
    setTestIsAnswerCorrect(isCorrect);
    setTestShowAnswerFeedback(true);
    
    feedbackScale.value = withSpring(1, { damping: 20, stiffness: 250 });
    feedbackOpacity.value = withTiming(1, { duration: 150 });
  };

  const handleTestSubmit = () => {
    if (!testSelectedAnswer || !testShowAnswerFeedback) return;

    const newAnswers = { ...testAnswers, [testCurrentIndex]: testSelectedAnswer };
    setTestAnswers(newAnswers);
    setTestShowAnswerFeedback(false);
    setTestIsAnswerCorrect(false);
    feedbackScale.value = 0;
    feedbackOpacity.value = 0;

    if (testCurrentIndex < testQuestions.length - 1) {
      questionCardOpacity.value = withTiming(0, { duration: 100 });
      questionCardTranslateX.value = withSpring(-300, { damping: 20, stiffness: 300 });
      
      setTimeout(() => {
        setTestCurrentIndex(testCurrentIndex + 1);
        setTestSelectedAnswer(newAnswers[testCurrentIndex + 1] || null);
        questionCardTranslateX.value = 300;
        questionCardOpacity.value = withTiming(1, { duration: 100 });
        questionCardTranslateX.value = withSpring(0, { damping: 20, stiffness: 300 });
      }, 100);
    } else {
      calculateTestScore(newAnswers);
    }
  };

  const calculateTestScore = async (finalAnswers: Record<number, string>) => {
    resultScale.value = withSpring(1, { damping: 20, stiffness: 250 });
    resultOpacity.value = withTiming(1, { duration: 200 });
    
    let correct = 0;
    let incorrect = 0;
    
    testQuestions.forEach((q, index) => {
      if (finalAnswers[index] === q.correctAnswer) {
        correct++;
      } else {
        incorrect++;
      }
    });

    if (testLesson) {
      await dbService.saveTestResult(testLesson.id, correct, testQuestions.length);
    }

    setTestResult({ correct, incorrect, total: testQuestions.length });
    setTestShowResult(true);
    await loadLessons(); // Reload to update test results
  };

  const handleTestTryAgain = () => {
    setTestShowResult(false);
    setTestResult(null);
    setTestCurrentIndex(0);
    setTestSelectedAnswer(null);
    setTestAnswers({});
    setTestShowAnswerFeedback(false);
    setTestIsAnswerCorrect(false);
    questionCardOpacity.value = 1;
    questionCardTranslateX.value = 0;
    feedbackScale.value = 0;
    feedbackOpacity.value = 0;
    progressWidth.value = 0;
    resultScale.value = 0;
    resultOpacity.value = 0;
  };

  const handleTestBackToLessons = () => {
    setShowTestView(false);
    setTestShowResult(false);
    setTestResult(null);
    setSelectedTestLessonId(null);
    setTestLesson(null);
    setTestCurrentIndex(0);
    setTestSelectedAnswer(null);
    setTestAnswers({});
    setTestShowAnswerFeedback(false);
    setTestIsAnswerCorrect(false);
    loadLessons();
  };

  const groupLessonsByCategoryAndDifficulty = (lessonsList: LessonWithProgress[]) => {
    const grouped: GroupedLessons = {};
    
    lessonsList.forEach((lesson) => {
      if (!grouped[lesson.category]) {
        grouped[lesson.category] = {};
      }
      if (!grouped[lesson.category][lesson.difficulty]) {
        grouped[lesson.category][lesson.difficulty] = [];
      }
      grouped[lesson.category][lesson.difficulty].push(lesson);
    });

    // Sort difficulties: Beginner -> Intermediate -> Advanced
    const difficultyOrder = ['Beginner', 'Intermediate', 'Advanced'];
    Object.keys(grouped).forEach((category) => {
      const sorted: { [difficulty: string]: LessonWithProgress[] } = {};
      difficultyOrder.forEach((difficulty) => {
        if (grouped[category][difficulty]) {
          sorted[difficulty] = grouped[category][difficulty];
        }
      });
      grouped[category] = sorted;
    });

    setGroupedLessons(grouped);
    
    // Only expand Beginner sections by default
    const beginnerSections = new Set<string>();
    Object.keys(grouped).forEach((category) => {
      // Only add Beginner difficulty sections
      if (grouped[category]['Beginner']) {
        beginnerSections.add(`${category}-Beginner`);
      }
    });
    setExpandedSections(beginnerSections);
  };

  const toggleSection = (sectionKey: string) => {
    const newExpanded = new Set(expandedSections);
    if (newExpanded.has(sectionKey)) {
      newExpanded.delete(sectionKey);
    } else {
      newExpanded.add(sectionKey);
    }
    setExpandedSections(newExpanded);
  };

  const handleStudy = (lessonId: number) => {
    router.push(`/(tabs)/study?lessonId=${lessonId}`);
  };

  const handleTest = async (lessonId: number) => {
    setShowTestView(true);
    setSelectedTestLessonId(lessonId);
    await loadTestData(lessonId);
  };

  const handleDelete = (lessonId: number, lessonTitle: string) => {
    Alert.alert(
      'Delete Lesson',
      `Are you sure you want to delete "${lessonTitle}"? This action cannot be undone.`,
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await dbService.deleteLesson(lessonId);
              loadLessons(); // Reload the list
            } catch (error) {
              Alert.alert('Error', `Failed to delete lesson: ${error instanceof Error ? error.message : 'Unknown error'}`);
            }
          },
        },
      ]
    );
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

  // Show test view if test is active
  if (showTestView) {
    if (!testLesson) {
      return (
        <View style={styles.container}>
          <Text style={styles.loadingText}>Loading...</Text>
        </View>
      );
    }

    if (testQuestions.length === 0) {
      return (
        <View style={styles.container}>
          <View style={styles.header}>
            <Text style={styles.appTitle}>English Master</Text>
            <Text style={styles.subtitle}>Learn English with flashcards & tests</Text>
          </View>
          <View style={styles.emptyState}>
            <Ionicons name="book-outline" size={64} color="#ccc" />
            <Text style={styles.emptyStateTitle}>No flashcards studied yet</Text>
            <Text style={styles.emptyStateText}>
              Study some flashcards first before taking the test!
            </Text>
            <TouchableOpacity
              style={styles.backToLessonsButton}
              onPress={handleTestBackToLessons}
            >
              <Ionicons name="arrow-back" size={20} color="#fff" />
              <Text style={styles.backToLessonsButtonText}>Back to Vocabularies</Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    }

    if (testShowResult && testResult) {
      const isPerfect = testResult.incorrect === 0;
      const scorePercentage = Math.round((testResult.correct / testResult.total) * 100);

      return (
        <View style={styles.container}>
          <View style={styles.header}>
            <Text style={styles.appTitle}>English Master</Text>
            <Text style={styles.subtitle}>Learn English with flashcards & tests</Text>
          </View>

          <Animated.View style={[styles.resultContainer, resultAnimatedStyle]}>
            {isPerfect ? (
              <>
                <View style={styles.resultIconContainer}>
                  <Ionicons name="trophy" size={80} color="#FFD700" />
                </View>
                <Text style={styles.resultTitle}>Congratulations!</Text>
                <Text style={styles.resultSubtitle}>You completed the test perfectly!</Text>
                <View style={styles.scoreContainer}>
                  <Text style={styles.scoreText}>{testResult.correct}/{testResult.total}</Text>
                  <Text style={styles.scorePercentage}>{scorePercentage}%</Text>
                </View>
                <View style={styles.successMessage}>
                  <Ionicons name="checkmark-circle" size={24} color="#4CAF50" />
                  <Text style={styles.successMessageText}>
                    You&apos;ve completed this test! Continue studying to unlock more vocabulary.
                  </Text>
                </View>
              </>
            ) : (
              <>
                <View style={styles.resultIconContainer}>
                  <Ionicons name="alert-circle" size={80} color="#FF9800" />
                </View>
                <Text style={styles.resultTitle}>Test Completed</Text>
                <Text style={styles.resultSubtitle}>You have {testResult.incorrect} incorrect answer{testResult.incorrect > 1 ? 's' : ''}</Text>
                <View style={styles.scoreContainer}>
                  <Text style={styles.scoreText}>{testResult.correct}/{testResult.total}</Text>
                  <Text style={styles.scorePercentage}>{scorePercentage}%</Text>
                </View>
                <View style={styles.errorMessage}>
                  <Ionicons name="close-circle" size={24} color="#F44336" />
                  <Text style={styles.errorMessageText}>
                    You have {testResult.incorrect} incorrect answer{testResult.incorrect > 1 ? 's' : ''}. Try again to improve your score!
                  </Text>
                </View>
              </>
            )}

            <View style={styles.resultButtons}>
              {!isPerfect && (
                <TouchableOpacity
                  style={styles.tryAgainButton}
                  onPress={handleTestTryAgain}
                >
                  <Ionicons name="refresh" size={20} color="#fff" />
                  <Text style={styles.tryAgainButtonText}>Try Again</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={styles.backToLessonsResultButton}
                onPress={handleTestBackToLessons}
              >
                <Ionicons name="arrow-back" size={20} color="#0a7ea4" />
                <Text style={styles.backToLessonsResultButtonText}>Back to Vocabularies</Text>
              </TouchableOpacity>
            </View>
          </Animated.View>
        </View>
      );
    }

    const currentQuestion = testQuestions[testCurrentIndex];
    const options = Array.isArray(currentQuestion.options) ? currentQuestion.options : [];

    return (
      <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
        <View style={styles.header}>
          <Text style={styles.appTitle}>English Master</Text>
          <Text style={styles.subtitle}>Learn English with flashcards & tests</Text>
        </View>

        <View style={styles.testInfo}>
          <View style={styles.testHeader}>
            <Text style={styles.testIcon}>{testLesson.icon}</Text>
            <Text style={styles.testTitle}>{testLesson.title} Test</Text>
            <TouchableOpacity
              style={styles.changeLessonButton}
              onPress={handleTestBackToLessons}
            >
              <Ionicons name="swap-horizontal" size={20} color="#0a7ea4" />
            </TouchableOpacity>
          </View>
          <View style={styles.progressContainer}>
            <View style={styles.progressBar}>
              <Animated.View style={[styles.progressFill, progressBarAnimatedStyle]} />
            </View>
            <Text style={styles.progressText}>{testCurrentIndex + 1}/{testQuestions.length}</Text>
          </View>
        </View>

        <Animated.View style={[styles.questionCard, questionCardAnimatedStyle]}>
          <Text style={styles.questionLabel}>What is the definition of:</Text>
          <Text style={styles.questionWord}>{currentQuestion.word}</Text>

          <View style={styles.optionsContainer}>
            {options.map((option, index) => {
              const isSelected = testSelectedAnswer === option;
              const isCorrect = option === currentQuestion.correctAnswer;
              const showFeedback = testShowAnswerFeedback && isSelected;
              
              return (
                <TouchableOpacity
                  key={index}
                  style={[
                    styles.optionButton,
                    isSelected && styles.optionButtonSelected,
                    showFeedback && isCorrect && styles.optionButtonCorrect,
                    showFeedback && !isCorrect && isSelected && styles.optionButtonIncorrect,
                  ]}
                  onPress={() => handleTestAnswerSelect(option)}
                  disabled={testShowAnswerFeedback}
                >
                  <View style={styles.optionContent}>
                    <Text
                      style={[
                        styles.optionText,
                        isSelected && styles.optionTextSelected,
                        showFeedback && isCorrect && styles.optionTextCorrect,
                        showFeedback && !isCorrect && isSelected && styles.optionTextIncorrect,
                      ]}
                    >
                      {option}
                    </Text>
                    {showFeedback && (
                      <Ionicons
                        name={isCorrect ? "checkmark-circle" : "close-circle"}
                        size={24}
                        color={isCorrect ? "#4CAF50" : "#F44336"}
                      />
                    )}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>

          {testShowAnswerFeedback && (
            <Animated.View style={[
              styles.feedbackContainer,
              testIsAnswerCorrect ? styles.feedbackCorrect : styles.feedbackIncorrect,
              feedbackAnimatedStyle
            ]}>
              <Ionicons
                name={testIsAnswerCorrect ? "checkmark-circle" : "close-circle"}
                size={24}
                color={testIsAnswerCorrect ? "#4CAF50" : "#F44336"}
              />
              <Text style={[
                styles.feedbackText,
                testIsAnswerCorrect ? styles.feedbackTextCorrect : styles.feedbackTextIncorrect
              ]}>
                {testIsAnswerCorrect ? "Correct!" : "Incorrect. The correct answer is: " + currentQuestion.correctAnswer}
              </Text>
            </Animated.View>
          )}

          <TouchableOpacity
            style={[
              styles.submitButton,
              (!testSelectedAnswer || !testShowAnswerFeedback) && styles.submitButtonDisabled,
            ]}
            onPress={handleTestSubmit}
            disabled={!testSelectedAnswer || !testShowAnswerFeedback}
          >
            <Text style={styles.submitButtonText}>
              {testCurrentIndex < testQuestions.length - 1 ? 'Next Question' : 'Finish Test'}
            </Text>
          </TouchableOpacity>
        </Animated.View>
      </ScrollView>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.appTitle}>English Master</Text>
        <Text style={styles.subtitle}>Learn English with flashcards & tests</Text>
      </View>

      <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionHeaderTop}>
            <Text style={styles.sectionTitle}>Your Lessons</Text>
            <TouchableOpacity
              style={styles.createButton}
              onPress={() => router.push('/create-lesson')}
            >
              <Ionicons name="add-circle" size={28} color="#0a7ea4" />
            </TouchableOpacity>
          </View>
          <Text style={styles.sectionSubtitle}>Choose a lesson to start learning</Text>
        </View>

        {/* Category Selector Tabs */}
        <View style={styles.categoryTabs}>
          <TouchableOpacity
            style={[
              styles.categoryTab,
              selectedCategory === 'TOEIC' && styles.categoryTabActive,
            ]}
            onPress={() => setSelectedCategory('TOEIC')}
          >
            <Text
              style={[
                styles.categoryTabText,
                selectedCategory === 'TOEIC' && styles.categoryTabTextActive,
              ]}
            >
              TOEIC
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.categoryTab,
              selectedCategory === 'IELTS' && styles.categoryTabActive,
            ]}
            onPress={() => setSelectedCategory('IELTS')}
          >
            <Text
              style={[
                styles.categoryTabText,
                selectedCategory === 'IELTS' && styles.categoryTabTextActive,
              ]}
            >
              IELTS
            </Text>
          </TouchableOpacity>
        </View>

        {/* Grouped Lessons by Category and Difficulty - Only show selected category */}
        {groupedLessons[selectedCategory] && (() => {
          const categoryLessons = groupedLessons[selectedCategory];
          const difficultyOrder = ['Beginner', 'Intermediate', 'Advanced'];
          
          return (
            <View style={styles.categorySection}>
              {/* Category Header */}
              <View style={styles.categoryHeader}>
                <Text style={styles.categoryTitle}>{selectedCategory}</Text>
                <Text style={styles.categoryCount}>
                  {Object.values(categoryLessons).reduce((sum, lessons) => sum + lessons.length, 0)} lessons
                </Text>
              </View>

              {/* Difficulty Sections */}
              {difficultyOrder.map((difficulty) => {
                const difficultyLessons = categoryLessons[difficulty];
                if (!difficultyLessons || difficultyLessons.length === 0) return null;

                const sectionKey = `${selectedCategory}-${difficulty}`;
                const isExpanded = expandedSections.has(sectionKey);
                const difficultyColors = getDifficultyColor(difficulty);

                return (
                  <View key={sectionKey} style={styles.difficultySection}>
                    {/* Difficulty Header */}
                    <TouchableOpacity
                      style={styles.difficultyHeader}
                      onPress={() => toggleSection(sectionKey)}
                    >
                      <View style={[styles.difficultyBadge, { backgroundColor: difficultyColors.bg }]}>
                        <Text style={[styles.difficultyText, { color: difficultyColors.text }]}>
                          {difficulty}
                        </Text>
                      </View>
                      <Text style={styles.difficultyCount}>{difficultyLessons.length} lessons</Text>
                      <Ionicons
                        name={isExpanded ? 'chevron-up' : 'chevron-down'}
                        size={20}
                        color="#666"
                        style={styles.chevronIcon}
                      />
                    </TouchableOpacity>

                    {/* Lessons List */}
                    {isExpanded && (
                      <View style={styles.lessonsList}>
                        {difficultyLessons.map((lesson, index) => (
                          <AnimatedLessonCard
                            key={lesson.id}
                            title={lesson.title}
                            category={lesson.category}
                            difficulty={lesson.difficulty}
                            icon={lesson.icon}
                            cardCount={lesson.cardCount}
                            studiedCount={lesson.studiedCount}
                            testResult={lesson.testResult}
                            difficultyColors={difficultyColors}
                            onStudy={() => handleStudy(lesson.id)}
                            onTest={() => handleTest(lesson.id)}
                            onDelete={() => handleDelete(lesson.id, lesson.title)}
                            index={index}
                          />
                        ))}
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          );
        })()}

        {/* Show message if no lessons in selected category */}
        {!groupedLessons[selectedCategory] && (
          <View style={styles.emptyState}>
            <Text style={styles.emptyStateText}>No lessons available for {selectedCategory}</Text>
          </View>
        )}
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
    padding: 20,
    paddingTop: 60,
    backgroundColor: '#fff',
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
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 100,
  },
  sectionHeader: {
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  sectionHeaderTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    flex: 1,
  },
  sectionSubtitle: {
    fontSize: 14,
    color: '#666',
  },
  createButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#f0f8ff',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 12,
  },
  categoryTabs: {
    flexDirection: 'row',
    marginHorizontal: 20,
    marginBottom: 20,
    backgroundColor: '#f5f5f5',
    borderRadius: 12,
    padding: 4,
  },
  categoryTab: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryTabActive: {
    backgroundColor: '#0a7ea4',
  },
  categoryTabText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#666',
  },
  categoryTabTextActive: {
    color: '#fff',
  },
  lessonsList: {
    paddingHorizontal: 20,
  },
  emptyState: {
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyStateText: {
    fontSize: 16,
    color: '#999',
    textAlign: 'center',
  },
  categorySection: {
    marginBottom: 24,
    paddingHorizontal: 20,
  },
  categoryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    paddingBottom: 8,
    borderBottomWidth: 2,
    borderBottomColor: '#0a7ea4',
  },
  categoryTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#0a7ea4',
  },
  categoryCount: {
    fontSize: 14,
    color: '#666',
    fontWeight: '600',
  },
  difficultySection: {
    marginBottom: 16,
    backgroundColor: '#f9f9f9',
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  difficultyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#fff',
  },
  difficultyCount: {
    flex: 1,
    fontSize: 14,
    color: '#666',
    marginLeft: 12,
  },
  chevronIcon: {
    marginLeft: 8,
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
    backgroundColor: '#f5f5f5',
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
  difficultyBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  difficultyText: {
    fontSize: 12,
    fontWeight: '600',
  },
  cardCount: {
    fontSize: 14,
    color: '#666',
    marginBottom: 16,
  },
  actionButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  studyButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0a7ea4',
    paddingVertical: 12,
    borderRadius: 12,
    gap: 8,
  },
  studyButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  testButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e0e0e0',
    paddingVertical: 12,
    borderRadius: 12,
    gap: 8,
  },
  testButtonText: {
    color: '#666',
    fontSize: 16,
    fontWeight: '600',
  },
  // Test styles
  contentContainer: {
    paddingBottom: 100,
  },
  loadingText: {
    textAlign: 'center',
    marginTop: 50,
    fontSize: 16,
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
    flex: 1,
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
  optionButtonCorrect: {
    backgroundColor: '#E8F5E9',
    borderColor: '#4CAF50',
  },
  optionButtonIncorrect: {
    backgroundColor: '#FFEBEE',
    borderColor: '#F44336',
  },
  optionContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flex: 1,
  },
  optionText: {
    fontSize: 16,
    color: '#333',
    flex: 1,
  },
  optionTextSelected: {
    color: '#0a7ea4',
    fontWeight: '600',
  },
  optionTextCorrect: {
    color: '#4CAF50',
    fontWeight: '600',
  },
  optionTextIncorrect: {
    color: '#F44336',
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
  feedbackContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    marginBottom: 16,
    gap: 12,
  },
  feedbackCorrect: {
    backgroundColor: '#E8F5E9',
    borderWidth: 1,
    borderColor: '#4CAF50',
  },
  feedbackIncorrect: {
    backgroundColor: '#FFEBEE',
    borderWidth: 1,
    borderColor: '#F44336',
  },
  feedbackText: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
  },
  feedbackTextCorrect: {
    color: '#2E7D32',
  },
  feedbackTextIncorrect: {
    color: '#C62828',
  },
  emptyStateTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginTop: 24,
    marginBottom: 12,
  },
  backToLessonsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0a7ea4',
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 12,
    gap: 8,
    marginTop: 16,
  },
  backToLessonsButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  resultContainer: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultIconContainer: {
    marginBottom: 24,
  },
  resultTitle: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 8,
    textAlign: 'center',
  },
  resultSubtitle: {
    fontSize: 18,
    color: '#666',
    marginBottom: 32,
    textAlign: 'center',
  },
  scoreContainer: {
    alignItems: 'center',
    marginBottom: 32,
  },
  scoreText: {
    fontSize: 48,
    fontWeight: 'bold',
    color: '#0a7ea4',
    marginBottom: 8,
  },
  scorePercentage: {
    fontSize: 24,
    color: '#666',
    fontWeight: '600',
  },
  successMessage: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E8F5E9',
    padding: 16,
    borderRadius: 12,
    marginBottom: 32,
    width: '100%',
    gap: 12,
  },
  successMessageText: {
    flex: 1,
    fontSize: 16,
    color: '#2E7D32',
    lineHeight: 24,
  },
  errorMessage: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFEBEE',
    padding: 16,
    borderRadius: 12,
    marginBottom: 32,
    width: '100%',
    gap: 12,
  },
  errorMessageText: {
    flex: 1,
    fontSize: 16,
    color: '#C62828',
    lineHeight: 24,
  },
  resultButtons: {
    width: '100%',
    gap: 12,
  },
  tryAgainButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0a7ea4',
    paddingVertical: 16,
    borderRadius: 12,
    gap: 8,
  },
  tryAgainButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  backToLessonsResultButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
    borderWidth: 2,
    borderColor: '#0a7ea4',
    paddingVertical: 16,
    borderRadius: 12,
    gap: 8,
  },
  backToLessonsResultButtonText: {
    color: '#0a7ea4',
    fontSize: 16,
    fontWeight: '600',
  },
  changeLessonButton: {
    padding: 8,
    marginLeft: 12,
  },
});

