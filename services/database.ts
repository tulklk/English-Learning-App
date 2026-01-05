import * as SQLite from 'expo-sqlite';

export interface Lesson {
  id: number;
  title: string;
  category: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  icon: string;
  iconColor: string;
  createdAt: string;
}

export interface Flashcard {
  id: number;
  lessonId: number;
  word: string;
  phonetic: string;
  definition: string;
  example?: string;
  order: number;
}

export interface TestQuestion {
  id: number;
  lessonId: number;
  word: string;
  correctAnswer: string;
  options: string;
  order: number;
}

export interface UserProgress {
  id: number;
  lessonId: number;
  totalCards: number;
  studiedCards: number;
  mastery: number;
  lastStudied: string;
}

export interface TestResult {
  id: number;
  lessonId: number;
  score: number;
  totalQuestions: number;
  completedAt: string;
}

export interface StudySession {
  id: number;
  lessonId: number;
  cardsStudied: number;
  completedAt: string;
}

class DatabaseService {
  private db: SQLite.SQLiteDatabase | null = null;
  private initialized: boolean = false;

  async init(): Promise<void> {
    if (this.initialized && this.db) {
      return; // Already initialized
    }
    
    try {
      this.db = await SQLite.openDatabaseAsync('english_master.db');
      
      // Check if tables exist and have correct schema
      let needsRecreate = false;
      try {
        // Check if flashcards table exists
        const tableInfo = await this.db.getFirstAsync<{ name: string }>(
          "SELECT name FROM sqlite_master WHERE type='table' AND name='flashcards'"
        );
        if (tableInfo) {
          // Table exists, try to query the order column - if it fails, schema is wrong
          try {
            await this.db.getFirstAsync('SELECT `order` FROM flashcards LIMIT 1');
          } catch (e) {
            // Schema is wrong, need to recreate
            console.log('Detected wrong schema, recreating tables...');
            needsRecreate = true;
          }
        }
      } catch (e) {
        // Error checking, assume tables don't exist or need recreation
        console.log('Error checking schema, will create tables...');
      }
      
      if (needsRecreate) {
        // Drop and recreate tables if they exist with wrong schema
        try {
          await this.db.execAsync('DROP TABLE IF EXISTS flashcards');
          await this.db.execAsync('DROP TABLE IF EXISTS test_questions');
        } catch (e) {
          // Ignore errors
        }
      }
      
      await this.createTables();
      await this.seedData();
      this.initialized = true;
    } catch (error) {
      console.error('Database initialization error:', error);
      this.initialized = false;
      throw error;
    }
  }

  private async createTables(): Promise<void> {
    if (!this.db) return;

    // Lessons table
    await this.db.execAsync(`
      CREATE TABLE IF NOT EXISTS lessons (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        category TEXT NOT NULL,
        difficulty TEXT NOT NULL,
        icon TEXT NOT NULL,
        iconColor TEXT NOT NULL,
        createdAt TEXT DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Flashcards table
    await this.db.execAsync(`
      CREATE TABLE IF NOT EXISTS flashcards (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        lessonId INTEGER NOT NULL,
        word TEXT NOT NULL,
        phonetic TEXT NOT NULL,
        definition TEXT NOT NULL,
        example TEXT,
        \`order\` INTEGER NOT NULL,
        FOREIGN KEY (lessonId) REFERENCES lessons(id)
      );
    `);

    // Test questions table
    await this.db.execAsync(`
      CREATE TABLE IF NOT EXISTS test_questions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        lessonId INTEGER NOT NULL,
        word TEXT NOT NULL,
        correctAnswer TEXT NOT NULL,
        options TEXT NOT NULL,
        \`order\` INTEGER NOT NULL,
        FOREIGN KEY (lessonId) REFERENCES lessons(id)
      );
    `);

    // User progress table
    await this.db.execAsync(`
      CREATE TABLE IF NOT EXISTS user_progress (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        lessonId INTEGER NOT NULL,
        totalCards INTEGER NOT NULL,
        studiedCards INTEGER DEFAULT 0,
        mastery REAL DEFAULT 0,
        lastStudied TEXT,
        FOREIGN KEY (lessonId) REFERENCES lessons(id),
        UNIQUE(lessonId)
      );
    `);

    // Test results table
    await this.db.execAsync(`
      CREATE TABLE IF NOT EXISTS test_results (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        lessonId INTEGER NOT NULL,
        score INTEGER NOT NULL,
        totalQuestions INTEGER NOT NULL,
        completedAt TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (lessonId) REFERENCES lessons(id)
      );
    `);

    // Study sessions table
    await this.db.execAsync(`
      CREATE TABLE IF NOT EXISTS study_sessions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        lessonId INTEGER NOT NULL,
        cardsStudied INTEGER NOT NULL,
        completedAt TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (lessonId) REFERENCES lessons(id)
      );
    `);
  }

  private async seedData(): Promise<void> {
    if (!this.db) return;

    // Check if data already exists
    const existingLessons = await this.db.getFirstAsync<{ count: number }>(
      'SELECT COUNT(*) as count FROM lessons'
    );
    
    // Check if flashcards exist
    const existingFlashcards = await this.db.getFirstAsync<{ count: number }>(
      'SELECT COUNT(*) as count FROM flashcards'
    );
    
    // If lessons exist but no flashcards, we need to seed flashcards
    if (existingLessons && existingLessons.count > 0) {
      if (!existingFlashcards || existingFlashcards.count === 0) {
        console.log('Lessons exist but no flashcards found, seeding flashcards...');
        // Get all lessons and seed their flashcards
        const lessons = await this.db.getAllAsync<Lesson>('SELECT * FROM lessons');
        for (const lesson of lessons) {
          await this.seedFlashcardsForLesson(lesson.id, lesson.title);
        }
      }
      return; // Data already seeded
    }

    // Insert lessons
    const lessons = [
      {
        title: 'Daily Conversations',
        category: 'Speaking',
        difficulty: 'Beginner',
        icon: '💬',
        iconColor: '#9B59B6',
      },
      {
        title: 'Business English',
        category: 'Professional',
        difficulty: 'Intermediate',
        icon: '💼',
        iconColor: '#8B4513',
      },
      {
        title: 'Travel Phrases',
        category: 'Travel',
        difficulty: 'Beginner',
        icon: '✈️',
        iconColor: '#3498DB',
      },
      {
        title: 'Academic Vocabulary',
        category: 'Education',
        difficulty: 'Advanced',
        icon: '📚',
        iconColor: '#27AE60',
      },
      {
        title: 'Food & Dining',
        category: 'Lifestyle',
        difficulty: 'Beginner',
        icon: '🍽️',
        iconColor: '#9B59B6',
      },
    ];

    for (const lesson of lessons) {
      const result = await this.db.runAsync(
        `INSERT INTO lessons (title, category, difficulty, icon, iconColor) VALUES (?, ?, ?, ?, ?)`,
        [lesson.title, lesson.category, lesson.difficulty, lesson.icon, lesson.iconColor]
      );
      const lessonId = result.lastInsertRowId;

      // Insert flashcards for each lesson
      const flashcards = this.getFlashcardsForLesson(lesson.title, lessonId!);
      for (const card of flashcards) {
        await this.db.runAsync(
          `INSERT INTO flashcards (lessonId, word, phonetic, definition, example, \`order\`) VALUES (?, ?, ?, ?, ?, ?)`,
          [lessonId, card.word, card.phonetic, card.definition, card.example || null, card.order]
        );
      }

      // Insert test questions for each lesson
      const testQuestions = this.getTestQuestionsForLesson(lesson.title, lessonId!);
      for (const question of testQuestions) {
        await this.db.runAsync(
          `INSERT INTO test_questions (lessonId, word, correctAnswer, options, \`order\`) VALUES (?, ?, ?, ?, ?)`,
          [lessonId, question.word, question.correctAnswer, JSON.stringify(question.options), question.order]
        );
      }

      // Initialize user progress
      await this.db.runAsync(
        `INSERT INTO user_progress (lessonId, totalCards, studiedCards, mastery) VALUES (?, ?, ?, ?)`,
        [lessonId, flashcards.length, 0, 0]
      );
    }
  }

  private getFlashcardsForLesson(lessonTitle: string, lessonId: number): Omit<Flashcard, 'id' | 'lessonId'>[] {
    const flashcards: Record<string, Omit<Flashcard, 'id' | 'lessonId'>[]> = {
      'Daily Conversations': [
        { word: 'Hello', phonetic: '/hə-ˈlō/', definition: 'A greeting used when meeting someone', example: 'Hello, how are you?', order: 1 },
        { word: 'Thank you', phonetic: '/θæŋk ju:/', definition: 'An expression of gratitude', example: 'Thank you for your help.', order: 2 },
        { word: 'Please', phonetic: '/plēz/', definition: 'Used to make a polite request', example: 'Please help me.', order: 3 },
        { word: 'Sorry', phonetic: '/ˈsär-ē/', definition: 'An expression of apology', example: 'Sorry for the mistake.', order: 4 },
        { word: 'Goodbye', phonetic: '/gud-ˈbī/', definition: 'A farewell expression', example: 'Goodbye, see you tomorrow.', order: 5 },
      ],
      'Business English': [
        { word: 'Meeting', phonetic: '/ˈmē-tiŋ/', definition: 'A gathering of people for discussion', example: 'We have a meeting at 3 PM.', order: 1 },
        { word: 'Deadline', phonetic: '/ˈded-ˌlīn/', definition: 'A time limit for completing a task', example: 'The deadline is Friday.', order: 2 },
        { word: 'Presentation', phonetic: '/ˌpre-zən-ˈtā-shən/', definition: 'A formal talk or demonstration', example: 'She gave a great presentation.', order: 3 },
        { word: 'Negotiate', phonetic: '/ni-ˈgō-shē-ˌāt/', definition: 'To discuss terms to reach an agreement', example: 'We need to negotiate the contract.', order: 4 },
        { word: 'Strategy', phonetic: '/ˈstra-tə-jē/', definition: 'A plan of action to achieve a goal', example: 'Our marketing strategy is effective.', order: 5 },
      ],
      'Travel Phrases': [
        { word: 'Airport', phonetic: '/ˈer-ˌpȯrt/', definition: 'A place where aircraft take off and land', example: 'We arrived at the airport early.', order: 1 },
        { word: 'Hotel', phonetic: '/hō-ˈtel/', definition: 'A place providing lodging for travelers', example: 'I booked a hotel room.', order: 2 },
        { word: 'Passport', phonetic: '/ˈpas-ˌpȯrt/', definition: 'An official document for travel', example: 'Don\'t forget your passport.', order: 3 },
        { word: 'Reservation', phonetic: '/ˌrez-ər-ˈvā-shən/', definition: 'A booking made in advance', example: 'I have a reservation for two.', order: 4 },
        { word: 'Destination', phonetic: '/ˌdes-tə-ˈnā-shən/', definition: 'The place to which someone is going', example: 'Paris is our destination.', order: 5 },
      ],
      'Academic Vocabulary': [
        { word: 'Hypothesis', phonetic: '/hī-ˈpä-thə-səs/', definition: 'A proposed explanation for a phenomenon', example: 'The scientist tested her hypothesis.', order: 1 },
        { word: 'Methodology', phonetic: '/ˌme-thə-ˈdä-lə-jē/', definition: 'A system of methods used in research', example: 'The research methodology was sound.', order: 2 },
        { word: 'Analysis', phonetic: '/ə-ˈna-lə-səs/', definition: 'Detailed examination of something', example: 'The data analysis revealed interesting patterns.', order: 3 },
        { word: 'Thesis', phonetic: '/ˈthē-səs/', definition: 'A statement or theory put forward', example: 'She defended her thesis successfully.', order: 4 },
        { word: 'Bibliography', phonetic: '/ˌbil-ē-ˈä-grə-fē/', definition: 'A list of sources cited in work', example: 'Include a bibliography in your paper.', order: 5 },
      ],
      'Food & Dining': [
        { word: 'Appetizer', phonetic: '/ˈa-pə-ˌtī-zər/', definition: 'A small dish served before the main course', example: 'We ordered an appetizer to share.', order: 1 },
        { word: 'Entrée', phonetic: '/ˈän-ˌtrā/', definition: 'The main course of a meal', example: 'The entrée was delicious.', order: 2 },
        { word: 'Dessert', phonetic: '/di-ˈzərt/', definition: 'A sweet dish served at the end of a meal', example: 'Would you like dessert?', order: 3 },
        { word: 'Beverage', phonetic: '/ˈbe-vrij/', definition: 'A drink, especially one other than water', example: 'What beverage would you like?', order: 4 },
        { word: 'Menu', phonetic: '/ˈmen-ˌyü/', definition: 'A list of dishes available at a restaurant', example: 'Can I see the menu, please?', order: 5 },
      ],
    };

    return flashcards[lessonTitle] || [];
  }

  private async seedFlashcardsForLesson(lessonId: number, lessonTitle: string): Promise<void> {
    if (!this.db) return;
    
    // Check if flashcards already exist for this lesson
    const existing = await this.db.getFirstAsync<{ count: number }>(
      'SELECT COUNT(*) as count FROM flashcards WHERE lessonId = ?',
      [lessonId]
    );
    if (existing && existing.count > 0) {
      return; // Already seeded
    }
    
    // Get flashcards data
    const flashcards = this.getFlashcardsForLesson(lessonTitle, lessonId);
    
    // Insert flashcards
    for (const card of flashcards) {
      await this.db.runAsync(
        `INSERT INTO flashcards (lessonId, word, phonetic, definition, example, \`order\`) VALUES (?, ?, ?, ?, ?, ?)`,
        [lessonId, card.word, card.phonetic, card.definition, card.example || null, card.order]
      );
    }
    
    // Also seed test questions
    const testQuestions = this.getTestQuestionsForLesson(lessonTitle, lessonId);
    for (const question of testQuestions) {
      // Check if question already exists
      const existingQ = await this.db.getFirstAsync<{ count: number }>(
        'SELECT COUNT(*) as count FROM test_questions WHERE lessonId = ? AND word = ?',
        [lessonId, question.word]
      );
      if (!existingQ || existingQ.count === 0) {
        await this.db.runAsync(
          `INSERT INTO test_questions (lessonId, word, correctAnswer, options, \`order\`) VALUES (?, ?, ?, ?, ?)`,
          [lessonId, question.word, question.correctAnswer, JSON.stringify(question.options), question.order]
        );
      }
    }
    
    // Update user progress if it exists
    const progress = await this.db.getFirstAsync<{ id: number }>(
      'SELECT id FROM user_progress WHERE lessonId = ?',
      [lessonId]
    );
    if (!progress) {
      await this.db.runAsync(
        `INSERT INTO user_progress (lessonId, totalCards, studiedCards, mastery) VALUES (?, ?, ?, ?)`,
        [lessonId, flashcards.length, 0, 0]
      );
    } else {
      await this.db.runAsync(
        `UPDATE user_progress SET totalCards = ? WHERE lessonId = ?`,
        [flashcards.length, lessonId]
      );
    }
    
    console.log(`Seeded ${flashcards.length} flashcards for lesson ${lessonId}`);
  }

  private getTestQuestionsForLesson(lessonTitle: string, lessonId: number): Omit<TestQuestion, 'id' | 'lessonId'>[] {
    const questions: Record<string, Omit<TestQuestion, 'id' | 'lessonId'>[]> = {
      'Daily Conversations': [
        {
          word: 'Hello',
          correctAnswer: 'A greeting',
          options: ['System of methods', 'A greeting', 'Booking arrangement', 'Very tasty'],
          order: 1,
        },
        {
          word: 'Thank you',
          correctAnswer: 'An expression of gratitude',
          options: ['A farewell', 'An expression of gratitude', 'A request', 'An apology'],
          order: 2,
        },
        {
          word: 'Please',
          correctAnswer: 'Used to make a polite request',
          options: ['A greeting', 'Used to make a polite request', 'An expression of thanks', 'A farewell'],
          order: 3,
        },
        {
          word: 'Sorry',
          correctAnswer: 'An expression of apology',
          options: ['A greeting', 'A request', 'An expression of apology', 'An expression of thanks'],
          order: 4,
        },
        {
          word: 'Goodbye',
          correctAnswer: 'A farewell expression',
          options: ['A greeting', 'A request', 'An expression of thanks', 'A farewell expression'],
          order: 5,
        },
      ],
      'Business English': [
        {
          word: 'Meeting',
          correctAnswer: 'A gathering of people for discussion',
          options: ['A document', 'A gathering of people for discussion', 'A deadline', 'A strategy'],
          order: 1,
        },
        {
          word: 'Deadline',
          correctAnswer: 'A time limit for completing a task',
          options: ['A meeting', 'A time limit for completing a task', 'A presentation', 'A negotiation'],
          order: 2,
        },
        {
          word: 'Presentation',
          correctAnswer: 'A formal talk or demonstration',
          options: ['A meeting', 'A deadline', 'A formal talk or demonstration', 'A strategy'],
          order: 3,
        },
        {
          word: 'Negotiate',
          correctAnswer: 'To discuss terms to reach an agreement',
          options: ['To present', 'To meet', 'To discuss terms to reach an agreement', 'To strategize'],
          order: 4,
        },
        {
          word: 'Strategy',
          correctAnswer: 'A plan of action to achieve a goal',
          options: ['A meeting', 'A deadline', 'A presentation', 'A plan of action to achieve a goal'],
          order: 5,
        },
      ],
      'Travel Phrases': [
        {
          word: 'Airport',
          correctAnswer: 'A place where aircraft take off and land',
          options: ['A hotel', 'A place where aircraft take off and land', 'A passport', 'A destination'],
          order: 1,
        },
        {
          word: 'Hotel',
          correctAnswer: 'A place providing lodging for travelers',
          options: ['An airport', 'A place providing lodging for travelers', 'A passport', 'A reservation'],
          order: 2,
        },
        {
          word: 'Passport',
          correctAnswer: 'An official document for travel',
          options: ['An airport', 'A hotel', 'An official document for travel', 'A destination'],
          order: 3,
        },
        {
          word: 'Reservation',
          correctAnswer: 'A booking made in advance',
          options: ['An airport', 'A hotel', 'A passport', 'A booking made in advance'],
          order: 4,
        },
        {
          word: 'Destination',
          correctAnswer: 'The place to which someone is going',
          options: ['An airport', 'A hotel', 'A reservation', 'The place to which someone is going'],
          order: 5,
        },
      ],
      'Academic Vocabulary': [
        {
          word: 'Hypothesis',
          correctAnswer: 'A proposed explanation for a phenomenon',
          options: ['A method', 'A proposed explanation for a phenomenon', 'An analysis', 'A thesis'],
          order: 1,
        },
        {
          word: 'Methodology',
          correctAnswer: 'A system of methods used in research',
          options: ['A hypothesis', 'A system of methods used in research', 'An analysis', 'A bibliography'],
          order: 2,
        },
        {
          word: 'Analysis',
          correctAnswer: 'Detailed examination of something',
          options: ['A hypothesis', 'A methodology', 'Detailed examination of something', 'A thesis'],
          order: 3,
        },
        {
          word: 'Thesis',
          correctAnswer: 'A statement or theory put forward',
          options: ['A hypothesis', 'A methodology', 'An analysis', 'A statement or theory put forward'],
          order: 4,
        },
        {
          word: 'Bibliography',
          correctAnswer: 'A list of sources cited in work',
          options: ['A hypothesis', 'A methodology', 'A thesis', 'A list of sources cited in work'],
          order: 5,
        },
      ],
      'Food & Dining': [
        {
          word: 'Appetizer',
          correctAnswer: 'A small dish served before the main course',
          options: ['A main course', 'A small dish served before the main course', 'A dessert', 'A beverage'],
          order: 1,
        },
        {
          word: 'Entrée',
          correctAnswer: 'The main course of a meal',
          options: ['An appetizer', 'The main course of a meal', 'A dessert', 'A menu'],
          order: 2,
        },
        {
          word: 'Dessert',
          correctAnswer: 'A sweet dish served at the end of a meal',
          options: ['An appetizer', 'An entrée', 'A sweet dish served at the end of a meal', 'A beverage'],
          order: 3,
        },
        {
          word: 'Beverage',
          correctAnswer: 'A drink, especially one other than water',
          options: ['An appetizer', 'An entrée', 'A dessert', 'A drink, especially one other than water'],
          order: 4,
        },
        {
          word: 'Menu',
          correctAnswer: 'A list of dishes available at a restaurant',
          options: ['An appetizer', 'An entrée', 'A dessert', 'A list of dishes available at a restaurant'],
          order: 5,
        },
      ],
    };

    return questions[lessonTitle] || [];
  }

  private async ensureInitialized(): Promise<void> {
    if (!this.initialized || !this.db) {
      await this.init();
    }
  }

  // Lesson methods
  async getAllLessons(): Promise<Lesson[]> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');
    return await this.db.getAllAsync<Lesson>('SELECT * FROM lessons ORDER BY id');
  }

  async getLessonById(id: number): Promise<Lesson | null> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');
    return await this.db.getFirstAsync<Lesson>('SELECT * FROM lessons WHERE id = ?', [id]);
  }

  async createLesson(lesson: {
    title: string;
    category: string;
    difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
    icon: string;
    iconColor: string;
  }): Promise<number> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');
    const result = await this.db.runAsync(
      `INSERT INTO lessons (title, category, difficulty, icon, iconColor) VALUES (?, ?, ?, ?, ?)`,
      [lesson.title, lesson.category, lesson.difficulty, lesson.icon, lesson.iconColor]
    );
    return result.lastInsertRowId as number;
  }

  async deleteLesson(lessonId: number): Promise<void> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');
    
    // Delete all related data (cascade delete)
    await this.db.runAsync('DELETE FROM flashcards WHERE lessonId = ?', [lessonId]);
    await this.db.runAsync('DELETE FROM test_questions WHERE lessonId = ?', [lessonId]);
    await this.db.runAsync('DELETE FROM user_progress WHERE lessonId = ?', [lessonId]);
    await this.db.runAsync('DELETE FROM test_results WHERE lessonId = ?', [lessonId]);
    await this.db.runAsync('DELETE FROM study_sessions WHERE lessonId = ?', [lessonId]);
    await this.db.runAsync('DELETE FROM lessons WHERE id = ?', [lessonId]);
  }

  async createFlashcard(flashcard: {
    lessonId: number;
    word: string;
    phonetic: string;
    definition: string;
    example: string | null;
    order: number;
  }): Promise<number> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');
    const result = await this.db.runAsync(
      `INSERT INTO flashcards (lessonId, word, phonetic, definition, example, \`order\`) VALUES (?, ?, ?, ?, ?, ?)`,
      [
        flashcard.lessonId,
        flashcard.word,
        flashcard.phonetic,
        flashcard.definition,
        flashcard.example,
        flashcard.order,
      ]
    );
    return result.lastInsertRowId as number;
  }

  // Flashcard methods
  async getFlashcardsByLessonId(lessonId: number): Promise<Flashcard[]> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');
    
    try {
      const cards = await this.db.getAllAsync<Flashcard>(
        'SELECT * FROM flashcards WHERE lessonId = ? ORDER BY `order`',
        [lessonId]
      );
      
      // If no cards found, check if we need to seed them
      if (cards.length === 0) {
        console.log(`No flashcards found for lesson ${lessonId}, checking if we need to seed...`);
        const lesson = await this.getLessonById(lessonId);
        if (lesson) {
          // Re-seed flashcards for this lesson
          await this.seedFlashcardsForLesson(lessonId, lesson.title);
          // Try again
          return await this.db.getAllAsync<Flashcard>(
            'SELECT * FROM flashcards WHERE lessonId = ? ORDER BY `order`',
            [lessonId]
          );
        }
      }
      
      return cards;
    } catch (error) {
      console.error('Error getting flashcards:', error);
      throw error;
    }
  }

  async getFlashcardById(id: number): Promise<Flashcard | null> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');
    return await this.db.getFirstAsync<Flashcard>('SELECT * FROM flashcards WHERE id = ?', [id]);
  }

  // Test question methods
  async getTestQuestionsByLessonId(lessonId: number): Promise<TestQuestion[]> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');
    const questions = await this.db.getAllAsync<TestQuestion>(
      'SELECT * FROM test_questions WHERE lessonId = ? ORDER BY `order`',
      [lessonId]
    );
    // Parse options JSON
    return questions.map(q => ({
      ...q,
      options: typeof q.options === 'string' ? JSON.parse(q.options) : q.options,
    }));
  }

  // Progress methods
  async getUserProgress(lessonId: number): Promise<UserProgress | null> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');
    return await this.db.getFirstAsync<UserProgress>(
      'SELECT * FROM user_progress WHERE lessonId = ?',
      [lessonId]
    );
  }

  async getAllUserProgress(): Promise<UserProgress[]> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');
    return await this.db.getAllAsync<UserProgress>('SELECT * FROM user_progress');
  }

  async updateProgress(lessonId: number, studiedCards: number, mastery: number): Promise<void> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');
    
    // Check if progress exists
    const existing = await this.db.getFirstAsync<{ id: number }>(
      'SELECT id FROM user_progress WHERE lessonId = ?',
      [lessonId]
    );
    
    if (existing) {
      await this.db.runAsync(
        `UPDATE user_progress SET studiedCards = ?, mastery = ?, lastStudied = CURRENT_TIMESTAMP WHERE lessonId = ?`,
        [studiedCards, mastery, lessonId]
      );
    } else {
      // Get total cards for this lesson
      const cards = await this.getFlashcardsByLessonId(lessonId);
      await this.db.runAsync(
        `INSERT INTO user_progress (lessonId, totalCards, studiedCards, mastery) VALUES (?, ?, ?, ?)`,
        [lessonId, cards.length, studiedCards, mastery]
      );
    }
  }

  // Test result methods
  async saveTestResult(lessonId: number, score: number, totalQuestions: number): Promise<void> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');
    await this.db.runAsync(
      'INSERT INTO test_results (lessonId, score, totalQuestions) VALUES (?, ?, ?)',
      [lessonId, score, totalQuestions]
    );
  }

  async getTestResults(lessonId?: number): Promise<TestResult[]> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');
    if (lessonId) {
      return await this.db.getAllAsync<TestResult>(
        'SELECT * FROM test_results WHERE lessonId = ? ORDER BY completedAt DESC',
        [lessonId]
      );
    }
    return await this.db.getAllAsync<TestResult>('SELECT * FROM test_results ORDER BY completedAt DESC LIMIT 10');
  }

  // Study session methods
  async saveStudySession(lessonId: number, cardsStudied: number): Promise<void> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');
    await this.db.runAsync(
      'INSERT INTO study_sessions (lessonId, cardsStudied) VALUES (?, ?)',
      [lessonId, cardsStudied]
    );
  }

  async getRecentStudySessions(limit: number = 5): Promise<StudySession[]> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');
    return await this.db.getAllAsync<StudySession>(
      'SELECT * FROM study_sessions ORDER BY completedAt DESC LIMIT ?',
      [limit]
    );
  }

  // Statistics methods
  async getTotalWordsStudied(): Promise<number> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');
    const result = await this.db.getFirstAsync<{ total: number }>(
      'SELECT SUM(studiedCards) as total FROM user_progress'
    );
    return result?.total || 0;
  }

  async getAverageScore(): Promise<number> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');
    const result = await this.db.getFirstAsync<{ avg: number }>(
      'SELECT AVG(CAST(score AS FLOAT) / totalQuestions * 100) as avg FROM test_results'
    );
    return Math.round(result?.avg || 0);
  }

  async getCurrentStreak(): Promise<number> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');
    // Simple implementation - count consecutive days with study sessions
    const sessions = await this.db.getAllAsync<{ completedAt: string }>(
      'SELECT DISTINCT DATE(completedAt) as completedAt FROM study_sessions ORDER BY completedAt DESC LIMIT 7'
    );
    // This is a simplified version - in production, you'd check for consecutive days
    return sessions.length;
  }

  async getTodayWordsStudied(): Promise<number> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');
    const result = await this.db.getFirstAsync<{ total: number }>(
      "SELECT SUM(cardsStudied) as total FROM study_sessions WHERE DATE(completedAt) = DATE('now')"
    );
    return result?.total || 0;
  }
}

export const dbService = new DatabaseService();

