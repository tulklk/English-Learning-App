import { dbService, GrammarRule, GrammarTestQuestion } from '@/services/database';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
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
    useAnimatedStyle,
    useSharedValue,
    withDelay,
    withTiming,
} from 'react-native-reanimated';

interface GrammarRuleWithProgress extends GrammarRule {
  studied: boolean;
}

export default function GrammarScreen() {
  const [grammarRules, setGrammarRules] = useState<GrammarRuleWithProgress[]>([]);
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('Beginner');
  const [expandedRules, setExpandedRules] = useState<Set<number>>(new Set());
  
  // Test view states
  const [showTestView, setShowTestView] = useState(false);
  const [showDifficultySelection, setShowDifficultySelection] = useState(false);
  const [selectedTestDifficulties, setSelectedTestDifficulties] = useState<Set<string>>(new Set());
  const [testQuestions, setTestQuestions] = useState<(Omit<GrammarTestQuestion, 'id' | 'options'> & { options: string[] })[]>([]);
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

  const loadGrammarRules = useCallback(async () => {
    try {
      await dbService.init();
      
      // Remove duplicates from all grammar questions first
      await dbService.removeDuplicateGrammarQuestions();
      
      const allRules = await dbService.getAllGrammarRules();
      const studiedRules = await dbService.getStudiedGrammarRules();
      const studiedIds = new Set(studiedRules.map(r => r.ruleId));

      const rulesWithProgress = allRules.map(rule => ({
        ...rule,
        studied: studiedIds.has(rule.id),
      }));

      setGrammarRules(rulesWithProgress);
    } catch (error) {
      console.error('Error loading grammar rules:', error);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!showTestView) {
        loadGrammarRules();
      }
    }, [loadGrammarRules, showTestView])
  );

  useEffect(() => {
    if (testQuestions.length > 0) {
      const newProgress = ((testCurrentIndex + 1) / testQuestions.length) * 100;
      progressWidth.value = withTiming(newProgress, { duration: 300 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [testCurrentIndex, testQuestions.length]);

  // Fisher-Yates shuffle algorithm for better randomization
  const shuffleArray = <T,>(array: T[]): T[] => {
    const shuffled = [...array];
    // Use timestamp as seed for different shuffle each time
    const seed = Date.now();
    let random = seed % 1000 / 1000;
    
    for (let i = shuffled.length - 1; i > 0; i--) {
      // Generate pseudo-random number based on seed
      random = (random * 9301 + 49297) % 233280;
      const j = Math.floor((random / 233280) * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  };

  const loadGrammarTestData = async () => {
    try {
      await dbService.init();
      
      // Remove duplicates first to ensure clean data
      await dbService.removeDuplicateGrammarQuestions();
      
      // Get all studied rules
      const studiedRules = await dbService.getStudiedGrammarRules();
      const studiedRuleIds = new Set(studiedRules.map(r => r.ruleId));
      
      if (studiedRuleIds.size === 0) {
        Alert.alert(
          'Chưa có nội dung để test',
          'Bạn cần "Mark as Studied" ít nhất một grammar rule trước khi có thể làm test.',
          [{ text: 'OK', onPress: () => setShowTestView(false) }]
        );
        return;
      }

      // Get all grammar rules to filter by difficulty
      const allRules = await dbService.getAllGrammarRules();
      const studiedRulesData = allRules.filter(rule => 
        studiedRuleIds.has(rule.id) && 
        selectedTestDifficulties.has(rule.difficulty)
      );

      if (studiedRulesData.length === 0) {
        Alert.alert(
          'Không có câu hỏi',
          `Không có grammar rules nào ở mức độ ${Array.from(selectedTestDifficulties).join(', ')} đã được "Mark as Studied".`,
          [{ text: 'OK', onPress: () => setShowTestView(false) }]
        );
        return;
      }

      const studiedRuleIdsForTest = new Set(studiedRulesData.map(r => r.id));
      
      // Get all questions from studied rules
      const allQuestions = await dbService.getGrammarTestQuestions();
      
      // Filter questions by studied rules
      const filteredQuestions = allQuestions.filter(q => studiedRuleIdsForTest.has(q.ruleId));
      
      // Group questions by difficulty
      const questionsByDifficulty: Record<string, typeof filteredQuestions> = {};
      for (const question of filteredQuestions) {
        const rule = studiedRulesData.find(r => r.id === question.ruleId);
        if (rule) {
          if (!questionsByDifficulty[rule.difficulty]) {
            questionsByDifficulty[rule.difficulty] = [];
          }
          questionsByDifficulty[rule.difficulty].push(question);
        }
      }

      // Calculate questions per difficulty (30 total)
      const totalDifficulties = selectedTestDifficulties.size;
      const questionsPerDifficulty = Math.floor(30 / totalDifficulties);
      const selectedDifficultiesArray = Array.from(selectedTestDifficulties);

      // Select questions from each difficulty
      const selectedQuestions: typeof filteredQuestions = [];
      for (const difficulty of selectedDifficultiesArray) {
        const questionsForDifficulty = questionsByDifficulty[difficulty] || [];
        if (questionsForDifficulty.length > 0) {
          // Shuffle questions for this difficulty
          const shuffled = shuffleArray(questionsForDifficulty);
          // Take up to questionsPerDifficulty questions
          const questionsToTake = Math.min(questionsPerDifficulty, shuffled.length);
          selectedQuestions.push(...shuffled.slice(0, questionsToTake));
        }
      }

      // If we have less than 30 questions, fill the rest randomly from all available
      if (selectedQuestions.length < 30) {
        const remaining = 30 - selectedQuestions.length;
        // Create a set of selected question unique keys (using question text as unique identifier to avoid duplicates)
        const selectedQuestionKeys = new Set(
          selectedQuestions.map(q => q.question.trim().toLowerCase())
        );
        const allRemaining = filteredQuestions.filter(
          q => !selectedQuestionKeys.has(q.question.trim().toLowerCase())
        );
        const shuffledRemaining = shuffleArray(allRemaining);
        selectedQuestions.push(...shuffledRemaining.slice(0, Math.min(remaining, shuffledRemaining.length)));
      }

      // Final shuffle of all selected questions to mix difficulties
      // Remove duplicates based on question text to ensure no repeated questions
      const uniqueQuestionsMap = new Map<string, typeof filteredQuestions[0]>();
      for (const q of selectedQuestions) {
        const key = q.question.trim().toLowerCase();
        if (!uniqueQuestionsMap.has(key)) {
          uniqueQuestionsMap.set(key, q);
        }
      }
      let uniqueQuestions = Array.from(uniqueQuestionsMap.values());
      
      // If we still don't have 30 unique questions, try to get more from all available
      if (uniqueQuestions.length < 30) {
        const remaining = 30 - uniqueQuestions.length;
        const usedKeys = new Set(uniqueQuestions.map(q => q.question.trim().toLowerCase()));
        const additionalQuestions = filteredQuestions.filter(
          q => !usedKeys.has(q.question.trim().toLowerCase())
        );
        const shuffledAdditional = shuffleArray(additionalQuestions);
        uniqueQuestions = [...uniqueQuestions, ...shuffledAdditional.slice(0, remaining)];
      }
      
      const finalQuestions = shuffleArray(uniqueQuestions).slice(0, 30);
      
      console.log(`Loaded ${finalQuestions.length} grammar test questions from ${studiedRulesData.length} studied rules`);
      console.log(`Questions distribution: ${selectedDifficultiesArray.map(d => {
        const count = finalQuestions.filter(q => {
          const rule = studiedRulesData.find(r => r.id === q.ruleId);
          return rule?.difficulty === d;
        }).length;
        return `${d}: ${count}`;
      }).join(', ')}`);

      if (finalQuestions.length > 0) {
        setTestQuestions(finalQuestions);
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
      } else {
        Alert.alert(
          'Không có câu hỏi',
          'Không có câu hỏi test nào cho các grammar rules đã chọn.',
          [{ text: 'OK', onPress: () => setShowTestView(false) }]
        );
      }
    } catch (error) {
      console.error('Error loading grammar test data:', error);
      Alert.alert('Lỗi', 'Có lỗi xảy ra khi tải dữ liệu test.');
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
    
    feedbackScale.value = withTiming(1, { duration: 200 });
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
      questionCardOpacity.value = withTiming(0, { duration: 150 });
      questionCardTranslateX.value = withTiming(-300, { duration: 200 });
      
      setTimeout(() => {
        setTestCurrentIndex(testCurrentIndex + 1);
        setTestSelectedAnswer(newAnswers[testCurrentIndex + 1] || null);
        questionCardTranslateX.value = 300;
        questionCardOpacity.value = withTiming(1, { duration: 150 });
        questionCardTranslateX.value = withTiming(0, { duration: 200 });
      }, 150);
    } else {
      calculateTestScore(newAnswers);
    }
  };

  const calculateTestScore = async (finalAnswers: Record<number, string>) => {
    resultScale.value = withTiming(1, { duration: 300 });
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

    setTestResult({ correct, incorrect, total: testQuestions.length });
    setTestShowResult(true);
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
    loadGrammarTestData();
  };

  const handleTestBackToGrammar = () => {
    setShowTestView(false);
    setShowDifficultySelection(false);
    setSelectedTestDifficulties(new Set());
    setTestShowResult(false);
    setTestResult(null);
    setTestCurrentIndex(0);
    setTestSelectedAnswer(null);
    setTestAnswers({});
    setTestShowAnswerFeedback(false);
    setTestIsAnswerCorrect(false);
    loadGrammarRules();
  };

  const toggleRule = (ruleId: number) => {
    const newExpanded = new Set(expandedRules);
    if (newExpanded.has(ruleId)) {
      newExpanded.delete(ruleId);
    } else {
      newExpanded.add(ruleId);
    }
    setExpandedRules(newExpanded);
  };

  const handleStudyRule = async (ruleId: number) => {
    await dbService.markGrammarRuleAsStudied(ruleId);
    loadGrammarRules();
  };

  const handleUnstudyRule = async (ruleId: number) => {
    await dbService.unmarkGrammarRuleAsStudied(ruleId);
    loadGrammarRules();
  };

  const handleUnstudyAllInLevel = async () => {
    Alert.alert(
      'Bỏ đánh dấu tất cả',
      `Bạn có chắc chắn muốn bỏ đánh dấu "đã học" cho tất cả grammar rules ở mức độ ${selectedDifficulty}?`,
      [
        {
          text: 'Hủy',
          style: 'cancel',
        },
        {
          text: 'Xác nhận',
          style: 'destructive',
          onPress: async () => {
            await dbService.unmarkAllGrammarRulesByDifficulty(selectedDifficulty);
            loadGrammarRules();
          },
        },
      ]
    );
  };

  const handleTestGrammar = () => {
    setShowDifficultySelection(true);
  };

  const handleDifficultyToggle = (difficulty: string) => {
    const newSelected = new Set(selectedTestDifficulties);
    if (newSelected.has(difficulty)) {
      newSelected.delete(difficulty);
    } else {
      newSelected.add(difficulty);
    }
    setSelectedTestDifficulties(newSelected);
  };

  const handleStartTest = async () => {
    if (selectedTestDifficulties.size === 0) {
      Alert.alert('Chọn độ khó', 'Vui lòng chọn ít nhất một mức độ khó để bắt đầu test.');
      return;
    }
    setShowDifficultySelection(false);
    setShowTestView(true);
    await loadGrammarTestData();
  };

  const filteredRules = grammarRules.filter(rule => rule.difficulty === selectedDifficulty);
  const difficultyOrder = ['Beginner', 'Intermediate', 'Advanced'];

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

  // Show difficulty selection modal
  if (showDifficultySelection) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.appTitle}>English Master</Text>
          <Text style={styles.subtitle}>Chọn mức độ khó để test</Text>
        </View>

        <ScrollView style={styles.selectionContainer} contentContainerStyle={styles.selectionContent}>
          <Text style={styles.selectionTitle}>Chọn mức độ khó (có thể chọn nhiều):</Text>

          <View style={styles.difficultySelectionContainer}>
            {difficultyOrder.map((difficulty) => {
              const isSelected = selectedTestDifficulties.has(difficulty);
              const colors = getDifficultyColor(difficulty);
              return (
                <TouchableOpacity
                  key={difficulty}
                  style={[
                    styles.difficultySelectionCard,
                    isSelected && { backgroundColor: colors.bg, borderColor: colors.text, borderWidth: 2 },
                  ]}
                  onPress={() => handleDifficultyToggle(difficulty)}
                >
                  <View style={styles.difficultySelectionContent}>
                    <View style={[styles.difficultySelectionBadge, { backgroundColor: isSelected ? colors.text : '#e0e0e0' }]}>
                      {isSelected && (
                        <Ionicons name="checkmark" size={20} color="#fff" />
                      )}
                    </View>
                    <Text
                      style={[
                        styles.difficultySelectionText,
                        isSelected && { color: colors.text, fontWeight: '600' },
                      ]}
                    >
                      {difficulty}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.selectionButtons}>
            <TouchableOpacity
              style={styles.cancelSelectionButton}
              onPress={() => {
                setShowDifficultySelection(false);
                setSelectedTestDifficulties(new Set());
              }}
            >
              <Text style={styles.cancelSelectionButtonText}>Hủy</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.startTestButton,
                selectedTestDifficulties.size === 0 && styles.startTestButtonDisabled,
              ]}
              onPress={handleStartTest}
              disabled={selectedTestDifficulties.size === 0}
            >
              <Ionicons name="play" size={20} color="#fff" />
              <Text style={styles.startTestButtonText}>Bắt đầu test</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    );
  }

  // Show test view if test is active
  if (showTestView) {
    if (testQuestions.length === 0) {
      return (
        <View style={styles.container}>
          <View style={styles.header}>
            <Text style={styles.appTitle}>English Master</Text>
            <Text style={styles.subtitle}>Learn English Grammar</Text>
          </View>
          <View style={styles.emptyState}>
            <Ionicons name="book-outline" size={64} color="#ccc" />
            <Text style={styles.emptyStateTitle}>No grammar test questions available</Text>
            <Text style={styles.emptyStateText}>
              Grammar test questions are being prepared!
            </Text>
            <TouchableOpacity
              style={styles.backToLessonsButton}
              onPress={handleTestBackToGrammar}
            >
              <Ionicons name="arrow-back" size={20} color="#fff" />
              <Text style={styles.backToLessonsButtonText}>Back to Grammar</Text>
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
            <Text style={styles.subtitle}>Learn English Grammar</Text>
          </View>

          <Animated.View style={[styles.resultContainer, resultAnimatedStyle]}>
            <View style={styles.resultContent}>
              <View style={[styles.resultIconContainer, isPerfect ? styles.resultIconPerfect : styles.resultIconGood]}>
                <Ionicons
                  name={isPerfect ? "trophy" : "checkmark-circle"}
                  size={64}
                  color="#fff"
                />
              </View>
              <Text style={styles.resultTitle}>
                {isPerfect ? "Perfect Score!" : "Test Complete!"}
              </Text>
              <Text style={styles.resultScore}>
                {testResult.correct}/{testResult.total} Correct
              </Text>
              <Text style={styles.resultPercentage}>{scorePercentage}%</Text>
              <View style={styles.resultStats}>
                <View style={styles.resultStatItem}>
                  <Ionicons name="checkmark-circle" size={24} color="#4CAF50" />
                  <Text style={styles.resultStatText}>{testResult.correct} Correct</Text>
                </View>
                <View style={styles.resultStatItem}>
                  <Ionicons name="close-circle" size={24} color="#F44336" />
                  <Text style={styles.resultStatText}>{testResult.incorrect} Incorrect</Text>
                </View>
              </View>
              <View style={styles.resultButtons}>
                <TouchableOpacity
                  style={styles.tryAgainButton}
                  onPress={handleTestTryAgain}
                >
                  <Ionicons name="refresh" size={20} color="#fff" />
                  <Text style={styles.tryAgainButtonText}>Try Again</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.backToLessonsResultButton}
                  onPress={handleTestBackToGrammar}
                >
                  <Ionicons name="arrow-back" size={20} color="#0a7ea4" />
                  <Text style={styles.backToLessonsResultButtonText}>Back to Grammar</Text>
                </TouchableOpacity>
              </View>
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
          <Text style={styles.subtitle}>Learn English Grammar</Text>
        </View>

        <View style={styles.testInfo}>
          <View style={styles.testHeader}>
            <Text style={styles.testTitle}>Grammar Test</Text>
            <TouchableOpacity
              style={styles.changeLessonButton}
              onPress={handleTestBackToGrammar}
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
          <Text style={styles.questionLabel}>Question:</Text>
          <Text style={styles.questionWord}>{currentQuestion.question}</Text>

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

          {testShowAnswerFeedback && currentQuestion.explanation && (
            <View style={styles.explanationContainer}>
              <Text style={styles.explanationTitle}>Explanation:</Text>
              <Text style={styles.explanationText}>{currentQuestion.explanation}</Text>
            </View>
          )}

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
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.appTitle}>English Master</Text>
        <Text style={styles.subtitle}>Learn English Grammar</Text>
      </View>

      {/* Difficulty Selector */}
      <View style={styles.difficultyTabs}>
        {difficultyOrder.map((difficulty) => {
          const isActive = selectedDifficulty === difficulty;
          const colors = getDifficultyColor(difficulty);
          return (
            <TouchableOpacity
              key={difficulty}
              style={[
                styles.difficultyTab,
                isActive && { backgroundColor: colors.bg, borderColor: colors.text },
              ]}
              onPress={() => setSelectedDifficulty(difficulty)}
            >
              <Text
                style={[
                  styles.difficultyTabText,
                  isActive && { color: colors.text, fontWeight: '600' },
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
              >
                {difficulty}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Unmark All Button */}
      {filteredRules.some(rule => rule.studied) && (
        <View style={styles.unmarkAllContainer}>
          <TouchableOpacity
            style={styles.unmarkAllButton}
            onPress={handleUnstudyAllInLevel}
          >
            <Ionicons name="close-circle-outline" size={18} color="#F44336" />
            <Text style={styles.unmarkAllButtonText}>
              Bỏ đánh dấu tất cả ({filteredRules.filter(r => r.studied).length})
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Grammar Rules List */}
      <View style={styles.rulesContainer}>
        {filteredRules.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="book-outline" size={64} color="#ccc" />
            <Text style={styles.emptyStateText}>No grammar rules available</Text>
          </View>
        ) : (
          filteredRules.map((rule, index) => {
            const isExpanded = expandedRules.has(rule.id);
            const colors = getDifficultyColor(rule.difficulty);
            
            return (
              <AnimatedGrammarCard
                key={rule.id}
                rule={rule}
                index={index}
                isExpanded={isExpanded}
                colors={colors}
                onToggle={() => toggleRule(rule.id)}
                onStudy={() => handleStudyRule(rule.id)}
                onUnstudy={() => handleUnstudyRule(rule.id)}
              />
            );
          })
        )}
      </View>

      {/* Test Button */}
      <TouchableOpacity style={styles.testButton} onPress={handleTestGrammar}>
        <Ionicons name="school" size={24} color="#fff" />
        <Text style={styles.testButtonText}>Test Grammar</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const AnimatedGrammarCard = ({
  rule,
  index,
  isExpanded,
  colors,
  onToggle,
  onStudy,
  onUnstudy,
}: {
  rule: GrammarRuleWithProgress;
  index: number;
  isExpanded: boolean;
  colors: { bg: string; text: string };
  onToggle: () => void;
  onStudy: () => void;
  onUnstudy: () => void;
}) => {
  const cardOpacity = useSharedValue(0);
  const cardTranslateY = useSharedValue(50);
  const contentHeight = useSharedValue(0);

  React.useEffect(() => {
    cardOpacity.value = withDelay(
      index * 100,
      withTiming(1, { duration: 300 })
    );
    cardTranslateY.value = withDelay(
      index * 100,
      withTiming(0, { duration: 300 })
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  React.useEffect(() => {
    contentHeight.value = withTiming(isExpanded ? 1 : 0, { duration: 300 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isExpanded]);

  const cardAnimatedStyle = useAnimatedStyle(() => ({
    opacity: cardOpacity.value,
    transform: [{ translateY: cardTranslateY.value }],
  }));

  const contentAnimatedStyle = useAnimatedStyle(() => ({
    maxHeight: contentHeight.value === 1 ? 1000 : 0,
    opacity: contentHeight.value,
  }));

  return (
    <Animated.View style={[styles.grammarCard, cardAnimatedStyle]}>
      <TouchableOpacity
        style={styles.grammarCardHeader}
        onPress={onToggle}
        activeOpacity={0.7}
      >
        <View style={styles.grammarCardHeaderLeft}>
          <View style={[styles.difficultyBadge, { backgroundColor: colors.bg }]}>
            <Text style={[styles.difficultyText, { color: colors.text }]}>
              {rule.difficulty}
            </Text>
          </View>
          <View style={styles.grammarCardInfo}>
            <Text style={styles.grammarCardTitle}>{rule.title}</Text>
            {rule.studied && (
              <View style={styles.studiedBadge}>
                <Ionicons name="checkmark-circle" size={14} color="#4CAF50" />
                <Text style={styles.studiedText}>Studied</Text>
              </View>
            )}
          </View>
        </View>
        <Ionicons
          name={isExpanded ? 'chevron-up' : 'chevron-down'}
          size={24}
          color="#666"
        />
      </TouchableOpacity>

      <Animated.View style={[styles.grammarCardContent, contentAnimatedStyle]}>
        <View style={styles.grammarCardBody}>
          <Text style={styles.grammarCardDescription}>{rule.description}</Text>
          
          {rule.descriptionVi && (
            <View style={styles.descriptionViContainer}>
              <Text style={styles.descriptionViText}>{rule.descriptionVi}</Text>
            </View>
          )}
          
          {rule.examples && rule.examples.length > 0 && (
            <View style={styles.examplesContainer}>
              <Text style={styles.examplesTitle}>Ví dụ:</Text>
              {rule.examples.map((example, idx) => (
                <View key={idx} style={styles.exampleItem}>
                  <Text style={styles.exampleText}>{example}</Text>
                </View>
              ))}
            </View>
          )}

          {rule.usage && (
            <View style={styles.usageContainer}>
              <Text style={styles.usageTitle}>Cách sử dụng:</Text>
              <Text style={styles.usageText}>{rule.usage}</Text>
              {rule.usageVi && (
                <Text style={styles.usageViText}>{rule.usageVi}</Text>
              )}
            </View>
          )}

          {!rule.studied ? (
            <TouchableOpacity
              style={styles.studyButton}
              onPress={onStudy}
            >
              <Ionicons name="checkmark-circle" size={20} color="#fff" />
              <Text style={styles.studyButtonText}>Mark as Studied</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={styles.unstudyButton}
              onPress={onUnstudy}
            >
              <Ionicons name="close-circle" size={20} color="#fff" />
              <Text style={styles.unstudyButtonText}>Unmark as Studied</Text>
            </TouchableOpacity>
          )}
        </View>
      </Animated.View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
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
  difficultyTabs: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    marginBottom: 20,
    gap: 12,
  },
  difficultyTab: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    backgroundColor: '#f5f5f5',
    alignItems: 'center',
  },
  difficultyTabText: {
    fontSize: 11,
    color: '#666',
    fontWeight: '500',
    textAlign: 'center',
  },
  rulesContainer: {
    paddingHorizontal: 20,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyStateText: {
    fontSize: 16,
    color: '#999',
    marginTop: 16,
  },
  grammarCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  grammarCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
  },
  grammarCardHeaderLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  difficultyBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  difficultyText: {
    fontSize: 8,
    fontWeight: '400',
  },
  grammarCardInfo: {
    flex: 1,
  },
  grammarCardTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 4,
  },
  studiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  studiedText: {
    fontSize: 12,
    color: '#4CAF50',
    fontWeight: '500',
  },
  grammarCardContent: {
    overflow: 'hidden',
  },
  grammarCardBody: {
    padding: 16,
    paddingTop: 0,
  },
  grammarCardDescription: {
    fontSize: 14,
    color: '#666',
    lineHeight: 22,
    marginBottom: 12,
  },
  descriptionViContainer: {
    backgroundColor: '#F0F8FF',
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
    borderLeftWidth: 3,
    borderLeftColor: '#0a7ea4',
  },
  descriptionViText: {
    fontSize: 14,
    color: '#333',
    lineHeight: 20,
    fontStyle: 'italic',
  },
  examplesContainer: {
    marginBottom: 16,
  },
  examplesTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  exampleItem: {
    backgroundColor: '#f5f5f5',
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
  },
  exampleText: {
    fontSize: 14,
    color: '#333',
    fontStyle: 'italic',
  },
  usageContainer: {
    marginBottom: 16,
  },
  usageTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  usageText: {
    fontSize: 14,
    color: '#666',
    lineHeight: 22,
    marginBottom: 8,
  },
  usageViText: {
    fontSize: 14,
    color: '#0a7ea4',
    lineHeight: 20,
    fontStyle: 'italic',
    fontWeight: '500',
  },
  studyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0a7ea4',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    gap: 8,
    marginTop: 8,
  },
  studyButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  unstudyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F44336',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    gap: 8,
    marginTop: 8,
  },
  unstudyButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  unmarkAllContainer: {
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  unmarkAllButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFEBEE',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#F44336',
    gap: 8,
  },
  unmarkAllButtonText: {
    color: '#F44336',
    fontSize: 14,
    fontWeight: '600',
  },
  testButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0a7ea4',
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 16,
    marginHorizontal: 20,
    marginTop: 20,
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 5,
  },
  testButtonText: {
    color: '#fff',
    fontSize: 18,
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
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 32,
    lineHeight: 28,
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
  explanationContainer: {
    backgroundColor: '#F5F5F5',
    padding: 16,
    borderRadius: 12,
    marginBottom: 16,
  },
  explanationTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  explanationText: {
    fontSize: 14,
    color: '#666',
    lineHeight: 20,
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
  resultContent: {
    alignItems: 'center',
    width: '100%',
  },
  resultIconContainer: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#0a7ea4',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  resultIconPerfect: {
    backgroundColor: '#4CAF50',
  },
  resultIconGood: {
    backgroundColor: '#0a7ea4',
  },
  resultTitle: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 8,
    textAlign: 'center',
  },
  resultScore: {
    fontSize: 24,
    fontWeight: '600',
    color: '#0a7ea4',
    marginBottom: 8,
  },
  resultPercentage: {
    fontSize: 48,
    fontWeight: 'bold',
    color: '#0a7ea4',
    marginBottom: 24,
  },
  resultStats: {
    flexDirection: 'row',
    gap: 24,
    marginBottom: 32,
  },
  resultStatItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  resultStatText: {
    fontSize: 16,
    color: '#333',
    fontWeight: '500',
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
  // Difficulty Selection Styles
  selectionContainer: {
    flex: 1,
  },
  selectionContent: {
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  selectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginTop: 20,
    marginBottom: 8,
  },
  selectionSubtitle: {
    fontSize: 14,
    color: '#666',
    marginBottom: 24,
    lineHeight: 20,
  },
  difficultySelectionContainer: {
    gap: 16,
    marginBottom: 32,
  },
  difficultySelectionCard: {
    backgroundColor: '#f5f5f5',
    borderRadius: 16,
    padding: 20,
    borderWidth: 2,
    borderColor: '#e0e0e0',
  },
  difficultySelectionContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  difficultySelectionBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  difficultySelectionText: {
    fontSize: 18,
    fontWeight: '500',
    color: '#666',
    flex: 1,
  },
  selectionButtons: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 20,
  },
  cancelSelectionButton: {
    flex: 1,
    backgroundColor: '#fff',
    borderWidth: 2,
    borderColor: '#e0e0e0',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  cancelSelectionButtonText: {
    color: '#666',
    fontSize: 16,
    fontWeight: '600',
  },
  startTestButton: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0a7ea4',
    paddingVertical: 16,
    borderRadius: 12,
    gap: 8,
  },
  startTestButtonDisabled: {
    backgroundColor: '#ccc',
  },
  startTestButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
