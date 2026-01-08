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
  definitionVi: string;
  example?: string;
  order: number;
}

export type TestType = 'multiple-choice' | 'fill-blank' | 'matching';

export interface TestQuestion {
  id: number;
  lessonId: number;
  word: string;
  correctAnswer: string;
  options: string;
  order: number;
  testType?: TestType;
  questionText?: string; // For fill-blank questions
  matchingPairs?: { word: string; definition: string }[]; // For matching questions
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
  testType?: TestType;
}

export interface StudySession {
  id: number;
  lessonId: number;
  cardsStudied: number;
  completedAt: string;
}

export interface GrammarRule {
  id: number;
  title: string;
  description: string;
  descriptionVi?: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  examples: string[];
  usage?: string;
  usageVi?: string;
  createdAt: string;
}

export interface GrammarTestQuestion {
  id: number;
  ruleId: number;
  question: string;
  correctAnswer: string;
  options: string;
  explanation?: string;
  order: number;
}

export interface StudiedGrammarRule {
  id: number;
  ruleId: number;
  studiedAt: string;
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
          } catch {
            // Schema is wrong, need to recreate
            console.log('Detected wrong schema, recreating tables...');
            needsRecreate = true;
          }
        }
      } catch {
        // Error checking, assume tables don't exist or need recreation
        console.log('Error checking schema, will create tables...');
      }
      
      if (needsRecreate) {
        // Drop and recreate tables if they exist with wrong schema
        try {
          await this.db.execAsync('DROP TABLE IF EXISTS flashcards');
          await this.db.execAsync('DROP TABLE IF EXISTS test_questions');
        } catch {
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
        definitionVi TEXT NOT NULL,
        example TEXT,
        \`order\` INTEGER NOT NULL,
        FOREIGN KEY (lessonId) REFERENCES lessons(id)
      );
    `);
    
    // Add definitionVi column if it doesn't exist (migration)
    try {
      await this.db.execAsync('ALTER TABLE flashcards ADD COLUMN definitionVi TEXT');
    } catch {
      // Column already exists, ignore
    }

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
        testType TEXT,
        FOREIGN KEY (lessonId) REFERENCES lessons(id)
      );
    `);
    
    // Add testType column if it doesn't exist (migration)
    try {
      await this.db.execAsync('ALTER TABLE test_results ADD COLUMN testType TEXT');
    } catch {
      // Column already exists, ignore
    }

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

    // Studied flashcards table - tracks which flashcards have been studied
    await this.db.execAsync(`
      CREATE TABLE IF NOT EXISTS studied_flashcards (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        flashcardId INTEGER NOT NULL,
        lessonId INTEGER NOT NULL,
        studiedAt TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (flashcardId) REFERENCES flashcards(id),
        FOREIGN KEY (lessonId) REFERENCES lessons(id),
        UNIQUE(flashcardId)
      );
    `);

    // Grammar rules table
    await this.db.execAsync(`
      CREATE TABLE IF NOT EXISTS grammar_rules (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        descriptionVi TEXT,
        difficulty TEXT NOT NULL,
        examples TEXT NOT NULL,
        usage TEXT,
        usageVi TEXT,
        createdAt TEXT DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Grammar test questions table
    await this.db.execAsync(`
      CREATE TABLE IF NOT EXISTS grammar_test_questions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ruleId INTEGER NOT NULL,
        question TEXT NOT NULL,
        correctAnswer TEXT NOT NULL,
        options TEXT NOT NULL,
        explanation TEXT,
        \`order\` INTEGER NOT NULL,
        FOREIGN KEY (ruleId) REFERENCES grammar_rules(id)
      );
    `);

    // Studied grammar rules table
    await this.db.execAsync(`
      CREATE TABLE IF NOT EXISTS studied_grammar_rules (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ruleId INTEGER NOT NULL,
        studiedAt TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (ruleId) REFERENCES grammar_rules(id),
        UNIQUE(ruleId)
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
      
      // Check if IELTS lessons exist, if not, add them
      const ieltsLessons = await this.db.getAllAsync<Lesson>(
        "SELECT * FROM lessons WHERE category = 'IELTS'"
      );
      
      if (ieltsLessons.length === 0) {
        console.log('IELTS lessons not found, adding them...');
        await this.addIELTSLessons();
      }
      
      return; // Data already seeded or updated
    }

    // Insert all lessons - TOEIC and IELTS Lessons
    const lessons = [
      // TOEIC Lessons
      {
        title: 'TOEIC Business Vocabulary',
        category: 'TOEIC',
        difficulty: 'Intermediate',
        icon: '📊',
        iconColor: '#0a7ea4',
      },
      {
        title: 'TOEIC Office & Workplace',
        category: 'TOEIC',
        difficulty: 'Intermediate',
        icon: '🏢',
        iconColor: '#34495E',
      },
      {
        title: 'TOEIC Finance & Banking',
        category: 'TOEIC',
        difficulty: 'Intermediate',
        icon: '💰',
        iconColor: '#F39C12',
      },
      {
        title: 'TOEIC Technology & IT',
        category: 'TOEIC',
        difficulty: 'Intermediate',
        icon: '💻',
        iconColor: '#3498DB',
      },
      {
        title: 'TOEIC Health & Medical',
        category: 'TOEIC',
        difficulty: 'Intermediate',
        icon: '🏥',
        iconColor: '#E74C3C',
      },
      {
        title: 'TOEIC Shopping & Retail',
        category: 'TOEIC',
        difficulty: 'Beginner',
        icon: '🛒',
        iconColor: '#9B59B6',
      },
      {
        title: 'TOEIC Transportation',
        category: 'TOEIC',
        difficulty: 'Beginner',
        icon: '🚗',
        iconColor: '#16A085',
      },
      {
        title: 'TOEIC Real Estate',
        category: 'TOEIC',
        difficulty: 'Intermediate',
        icon: '🏠',
        iconColor: '#E67E22',
      },
      {
        title: 'TOEIC Manufacturing',
        category: 'TOEIC',
        difficulty: 'Advanced',
        icon: '🏭',
        iconColor: '#7F8C8D',
      },
      {
        title: 'TOEIC Human Resources',
        category: 'TOEIC',
        difficulty: 'Intermediate',
        icon: '👥',
        iconColor: '#2980B9',
      },
      // IELTS Lessons
      {
        title: 'IELTS Academic Vocabulary',
        category: 'IELTS',
        difficulty: 'Intermediate',
        icon: '📝',
        iconColor: '#9C27B0',
      },
      {
        title: 'IELTS Writing & Speaking',
        category: 'IELTS',
        difficulty: 'Advanced',
        icon: '✍️',
        iconColor: '#E91E63',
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
          `INSERT INTO flashcards (lessonId, word, phonetic, definition, definitionVi, example, \`order\`) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [lessonId, card.word, card.phonetic, card.definition, card.definitionVi, card.example || null, card.order]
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

  async ensureIELTSLessons(): Promise<void> {
    await this.ensureInitialized();
    if (!this.db) return;

    const ieltsLessons = await this.db.getAllAsync<Lesson>(
      "SELECT * FROM lessons WHERE category = 'IELTS'"
    );
    
    if (ieltsLessons.length === 0) {
      console.log('IELTS lessons not found, adding them...');
      await this.addIELTSLessons();
    }
  }

  private async addIELTSLessons(): Promise<void> {
    if (!this.db) return;

    const ieltsLessons = [
      {
        title: 'IELTS Academic Vocabulary',
        category: 'IELTS',
        difficulty: 'Intermediate',
        icon: '📝',
        iconColor: '#9C27B0',
      },
      {
        title: 'IELTS Writing & Speaking',
        category: 'IELTS',
        difficulty: 'Advanced',
        icon: '✍️',
        iconColor: '#E91E63',
      },
    ];

    for (const lesson of ieltsLessons) {
      // Check if lesson already exists
      const existing = await this.db.getFirstAsync<{ id: number }>(
        'SELECT id FROM lessons WHERE title = ?',
        [lesson.title]
      );

      if (existing) {
        console.log(`Lesson "${lesson.title}" already exists, skipping...`);
        continue;
      }

      const result = await this.db.runAsync(
        `INSERT INTO lessons (title, category, difficulty, icon, iconColor) VALUES (?, ?, ?, ?, ?)`,
        [lesson.title, lesson.category, lesson.difficulty, lesson.icon, lesson.iconColor]
      );
      const lessonId = result.lastInsertRowId;

      // Insert flashcards for each lesson
      const flashcards = this.getFlashcardsForLesson(lesson.title, lessonId!);
      for (const card of flashcards) {
        await this.db.runAsync(
          `INSERT INTO flashcards (lessonId, word, phonetic, definition, definitionVi, example, \`order\`) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [lessonId, card.word, card.phonetic, card.definition, card.definitionVi, card.example || null, card.order]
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

      console.log(`Added IELTS lesson: ${lesson.title}`);
    }
  }

  private getFlashcardsForLesson(lessonTitle: string, lessonId: number): Omit<Flashcard, 'id' | 'lessonId'>[] {
    const flashcards: Record<string, Omit<Flashcard, 'id' | 'lessonId'>[]> = {
      // TOEIC Lessons - Each lesson has 100 words
      'TOEIC Business Vocabulary': [
        { word: 'Revenue', phonetic: '/ˈrev-ə-ˌnü/', definition: 'Income, especially when of a company or organization', definitionVi: 'Doanh thu', example: 'The company\'s revenue increased by 20% this year.', order: 1 },
        { word: 'Expense', phonetic: '/ik-ˈspens/', definition: 'The cost required for something', definitionVi: 'Chi phí', example: 'Travel expenses will be reimbursed.', order: 2 },
        { word: 'Profit', phonetic: '/ˈprä-fət/', definition: 'A financial gain, especially the difference between amount earned and amount spent', definitionVi: 'Lợi nhuận', example: 'The business made a profit of $50,000.', order: 3 },
        { word: 'Budget', phonetic: '/ˈbə-jət/', definition: 'An estimate of income and expenditure for a set period', definitionVi: 'Ngân sách', example: 'We need to stay within our budget.', order: 4 },
        { word: 'Invoice', phonetic: '/ˈin-ˌvois/', definition: 'A list of goods sent or services provided with a statement of the sum due', definitionVi: 'Hóa đơn', example: 'Please send the invoice by email.', order: 5 },
        { word: 'Contract', phonetic: '/ˈkän-ˌtrakt/', definition: 'A written or spoken agreement', definitionVi: 'Hợp đồng', example: 'The contract will be signed next week.', order: 6 },
        { word: 'Client', phonetic: '/ˈklī-ənt/', definition: 'A person or organization using the services of a professional', definitionVi: 'Khách hàng', example: 'Our client requested a meeting.', order: 7 },
        { word: 'Merchandise', phonetic: '/ˈmər-chən-ˌdīz/', definition: 'Goods to be bought and sold', definitionVi: 'Hàng hóa', example: 'The merchandise arrived yesterday.', order: 8 },
        { word: 'Wholesale', phonetic: '/ˈhōl-ˌsāl/', definition: 'The selling of goods in large quantities to be retailed by others', definitionVi: 'Bán buôn', example: 'We buy products at wholesale prices.', order: 9 },
        { word: 'Retail', phonetic: '/ˈrē-ˌtāl/', definition: 'The sale of goods to the public in relatively small quantities', definitionVi: 'Bán lẻ', example: 'The retail price is higher than wholesale.', order: 10 },
        { word: 'Asset', phonetic: '/ˈa-ˌset/', definition: 'A useful or valuable thing', definitionVi: 'Tài sản', example: 'The company\'s assets are worth millions.', order: 11 },
        { word: 'Liability', phonetic: '/ˌlī-ə-ˈbi-lə-tē/', definition: 'The state of being responsible for something', definitionVi: 'Nghĩa vụ, trách nhiệm', example: 'The company has significant liabilities.', order: 12 },
        { word: 'Capital', phonetic: '/ˈka-pə-təl/', definition: 'Wealth in the form of money or assets', definitionVi: 'Vốn', example: 'We need more capital to expand.', order: 13 },
        { word: 'Investment', phonetic: '/in-ˈvest-mənt/', definition: 'The action of investing money for profit', definitionVi: 'Đầu tư', example: 'This is a good investment opportunity.', order: 14 },
        { word: 'Stock', phonetic: '/ˈstäk/', definition: 'Shares of a company', definitionVi: 'Cổ phiếu', example: 'The stock price rose today.', order: 15 },
        { word: 'Shareholder', phonetic: '/ˈsher-ˌhōl-dər/', definition: 'An owner of shares in a company', definitionVi: 'Cổ đông', example: 'The shareholders approved the merger.', order: 16 },
        { word: 'Dividend', phonetic: '/ˈdi-və-ˌdend/', definition: 'A sum of money paid regularly to shareholders', definitionVi: 'Cổ tức', example: 'The company pays quarterly dividends.', order: 17 },
        { word: 'Equity', phonetic: '/ˈe-kwə-tē/', definition: 'The value of shares issued by a company', definitionVi: 'Vốn chủ sở hữu', example: 'The company has strong equity.', order: 18 },
        { word: 'Debt', phonetic: '/ˈdet/', definition: 'Something that is owed', definitionVi: 'Nợ', example: 'The company reduced its debt.', order: 19 },
        { word: 'Bankruptcy', phonetic: '/ˈbaŋ(k)-rəp(t)-sē/', definition: 'The state of being unable to pay debts', definitionVi: 'Phá sản', example: 'The company filed for bankruptcy.', order: 20 },
        { word: 'Merger', phonetic: '/ˈmər-jər/', definition: 'The combination of two companies', definitionVi: 'Sáp nhập', example: 'The merger was completed last month.', order: 21 },
        { word: 'Acquisition', phonetic: '/ˌa-kwə-ˈzi-shən/', definition: 'The act of buying another company', definitionVi: 'Mua lại', example: 'The acquisition was successful.', order: 22 },
        { word: 'Partnership', phonetic: '/ˈpärt-nər-ˌship/', definition: 'A business relationship between two or more parties', definitionVi: 'Quan hệ đối tác', example: 'We formed a partnership with them.', order: 23 },
        { word: 'Corporation', phonetic: '/ˌkȯr-pə-ˈrā-shən/', definition: 'A large company or group of companies', definitionVi: 'Tập đoàn', example: 'It\'s a multinational corporation.', order: 24 },
        { word: 'Subsidiary', phonetic: '/səb-ˈsi-dē-ˌer-ē/', definition: 'A company controlled by another', definitionVi: 'Công ty con', example: 'This is our subsidiary in Asia.', order: 25 },
        { word: 'Franchise', phonetic: '/ˈfran-ˌchīz/', definition: 'A business operating under a license', definitionVi: 'Nhượng quyền', example: 'They opened a new franchise.', order: 26 },
        { word: 'Vendor', phonetic: '/ˈven-dər/', definition: 'A person or company offering something for sale', definitionVi: 'Nhà cung cấp', example: 'We need to find a new vendor.', order: 27 },
        { word: 'Distributor', phonetic: '/di-ˈstri-byə-tər/', definition: 'A company that supplies goods to retailers', definitionVi: 'Nhà phân phối', example: 'Contact the distributor for orders.', order: 28 },
        { word: 'Manufacturer', phonetic: '/ˌman-yə-ˈfak-chər-ər/', definition: 'A company that makes goods', definitionVi: 'Nhà sản xuất', example: 'The manufacturer recalled the product.', order: 29 },
        { word: 'Supplier', phonetic: '/sə-ˈplī-ər/', definition: 'A person or organization that provides goods', definitionVi: 'Nhà cung cấp', example: 'Our supplier delivers weekly.', order: 30 },
        { word: 'Competitor', phonetic: '/kəm-ˈpe-tə-tər/', definition: 'A person or organization competing with others', definitionVi: 'Đối thủ cạnh tranh', example: 'Our competitor launched a new product.', order: 31 },
        { word: 'Market', phonetic: '/ˈmär-kət/', definition: 'A place where goods are traded', definitionVi: 'Thị trường', example: 'We entered a new market.', order: 32 },
        { word: 'Market share', phonetic: '/ˈmär-kət ˈsher/', definition: 'The portion of a market controlled by a company', definitionVi: 'Thị phần', example: 'Our market share increased.', order: 33 },
        { word: 'Brand', phonetic: '/ˈbrand/', definition: 'A type of product made by a particular company', definitionVi: 'Thương hiệu', example: 'This is a well-known brand.', order: 34 },
        { word: 'Product', phonetic: '/ˈprä-(ˌ)dəkt/', definition: 'An article or substance manufactured for sale', definitionVi: 'Sản phẩm', example: 'The new product is selling well.', order: 35 },
        { word: 'Service', phonetic: '/ˈsər-vəs/', definition: 'The action of helping or doing work for someone', definitionVi: 'Dịch vụ', example: 'Customer service is excellent.', order: 36 },
        { word: 'Quality', phonetic: '/ˈkwä-lə-tē/', definition: 'The standard of something', definitionVi: 'Chất lượng', example: 'We maintain high quality standards.', order: 37 },
        { word: 'Price', phonetic: '/ˈprīs/', definition: 'The amount of money expected for something', definitionVi: 'Giá', example: 'The price is too high.', order: 38 },
        { word: 'Cost', phonetic: '/ˈkȯst/', definition: 'The amount required to produce something', definitionVi: 'Chi phí', example: 'Production costs are rising.', order: 39 },
        { word: 'Value', phonetic: '/ˈval-yü/', definition: 'The worth of something', definitionVi: 'Giá trị', example: 'This product offers great value.', order: 40 },
        { word: 'Sale', phonetic: '/ˈsāl/', definition: 'The exchange of a commodity for money', definitionVi: 'Bán hàng', example: 'The sale was completed yesterday.', order: 41 },
        { word: 'Purchase', phonetic: '/ˈpər-chəs/', definition: 'The action of buying something', definitionVi: 'Mua hàng', example: 'Make a purchase online.', order: 42 },
        { word: 'Order', phonetic: '/ˈȯr-dər/', definition: 'A request for goods or services', definitionVi: 'Đơn hàng', example: 'Place your order now.', order: 43 },
        { word: 'Payment', phonetic: '/ˈpā-mənt/', definition: 'The action of paying money', definitionVi: 'Thanh toán', example: 'Payment is due next week.', order: 44 },
        { word: 'Refund', phonetic: '/ˈrē-ˌfənd/', definition: 'Money returned to a purchaser', definitionVi: 'Hoàn tiền', example: 'Request a refund within 30 days.', order: 45 },
        { word: 'Discount', phonetic: '/ˈdis-ˌkau̇nt/', definition: 'A deduction from the usual cost', definitionVi: 'Giảm giá', example: 'Get 20% discount today.', order: 46 },
        { word: 'Promotion', phonetic: '/prə-ˈmō-shən/', definition: 'Activity that supports or encourages sales', definitionVi: 'Khuyến mãi', example: 'The promotion ends tomorrow.', order: 47 },
        { word: 'Advertisement', phonetic: '/ˌad-vər-ˈtīz-mənt/', definition: 'A notice promoting a product or service', definitionVi: 'Quảng cáo', example: 'The advertisement was effective.', order: 48 },
        { word: 'Marketing', phonetic: '/ˈmär-kə-tiŋ/', definition: 'The action of promoting and selling products', definitionVi: 'Tiếp thị', example: 'Our marketing strategy works.', order: 49 },
        { word: 'Advertising', phonetic: '/ˈad-vər-ˌtī-ziŋ/', definition: 'The activity of producing advertisements', definitionVi: 'Quảng cáo', example: 'Advertising costs are high.', order: 50 },
        { word: 'Campaign', phonetic: '/kam-ˈpān/', definition: 'A series of activities to achieve a goal', definitionVi: 'Chiến dịch', example: 'The marketing campaign was successful.', order: 51 },
        { word: 'Target', phonetic: '/ˈtär-gət/', definition: 'A goal or objective', definitionVi: 'Mục tiêu', example: 'We reached our sales target.', order: 52 },
        { word: 'Goal', phonetic: '/ˈgōl/', definition: 'An aim or desired result', definitionVi: 'Mục tiêu', example: 'Our goal is to increase sales.', order: 53 },
        { word: 'Objective', phonetic: '/əb-ˈjek-tiv/', definition: 'A thing aimed at or sought', definitionVi: 'Mục tiêu', example: 'The objective is clear.', order: 54 },
        { word: 'Strategy', phonetic: '/ˈstra-tə-jē/', definition: 'A plan of action to achieve a goal', definitionVi: 'Chiến lược', example: 'Our marketing strategy is effective.', order: 55 },
        { word: 'Plan', phonetic: '/ˈplan/', definition: 'A detailed proposal for doing something', definitionVi: 'Kế hoạch', example: 'We need a new business plan.', order: 56 },
        { word: 'Project', phonetic: '/ˈprä-ˌjekt/', definition: 'An individual or collaborative enterprise', definitionVi: 'Dự án', example: 'The project is on schedule.', order: 57 },
        { word: 'Task', phonetic: '/ˈtask/', definition: 'A piece of work to be done', definitionVi: 'Nhiệm vụ', example: 'Complete this task by Friday.', order: 58 },
        { word: 'Assignment', phonetic: '/ə-ˈsīn-mənt/', definition: 'A task or piece of work assigned', definitionVi: 'Phân công', example: 'This is your new assignment.', order: 59 },
        { word: 'Deadline', phonetic: '/ˈded-ˌlīn/', definition: 'A time limit for completing a task', definitionVi: 'Hạn chót', example: 'The deadline is Friday.', order: 60 },
        { word: 'Schedule', phonetic: '/ˈske-jəl/', definition: 'A plan for carrying out a process', definitionVi: 'Lịch trình', example: 'Check my schedule for availability.', order: 61 },
        { word: 'Timeline', phonetic: '/ˈtīm-ˌlīn/', definition: 'A schedule of events', definitionVi: 'Thời gian biểu', example: 'The timeline is tight.', order: 62 },
        { word: 'Milestone', phonetic: '/ˈmīl-ˌstōn/', definition: 'A significant point in development', definitionVi: 'Cột mốc', example: 'We reached a major milestone.', order: 63 },
        { word: 'Progress', phonetic: '/ˈprä-gres/', definition: 'Forward movement toward a goal', definitionVi: 'Tiến độ', example: 'We made good progress today.', order: 64 },
        { word: 'Achievement', phonetic: '/ə-ˈchēv-mənt/', definition: 'A thing done successfully', definitionVi: 'Thành tựu', example: 'This is a great achievement.', order: 65 },
        { word: 'Success', phonetic: '/sək-ˈses/', definition: 'The accomplishment of an aim', definitionVi: 'Thành công', example: 'The project was a success.', order: 66 },
        { word: 'Failure', phonetic: '/ˈfāl-yər/', definition: 'Lack of success', definitionVi: 'Thất bại', example: 'The product launch was a failure.', order: 67 },
        { word: 'Risk', phonetic: '/ˈrisk/', definition: 'A situation involving exposure to danger', definitionVi: 'Rủi ro', example: 'This investment has high risk.', order: 68 },
        { word: 'Opportunity', phonetic: '/ˌä-pər-ˈtü-nə-tē/', definition: 'A set of circumstances making something possible', definitionVi: 'Cơ hội', example: 'This is a great opportunity.', order: 69 },
        { word: 'Challenge', phonetic: '/ˈcha-lənj/', definition: 'A difficult task or situation', definitionVi: 'Thách thức', example: 'We face many challenges.', order: 70 },
        { word: 'Problem', phonetic: '/ˈprä-bləm/', definition: 'A matter or situation regarded as unwelcome', definitionVi: 'Vấn đề', example: 'We need to solve this problem.', order: 71 },
        { word: 'Solution', phonetic: '/sə-ˈlü-shən/', definition: 'A means of solving a problem', definitionVi: 'Giải pháp', example: 'We found a solution.', order: 72 },
        { word: 'Issue', phonetic: '/ˈi-shü/', definition: 'An important topic or problem', definitionVi: 'Vấn đề', example: 'We discussed the issue in the meeting.', order: 73 },
        { word: 'Concern', phonetic: '/kən-ˈsərn/', definition: 'A matter of interest or importance', definitionVi: 'Mối quan tâm', example: 'This is a major concern.', order: 74 },
        { word: 'Priority', phonetic: '/prī-ˈȯr-ə-tē/', definition: 'The fact of being more important', definitionVi: 'Ưu tiên', example: 'This is our top priority.', order: 75 },
        { word: 'Urgent', phonetic: '/ˈər-jənt/', definition: 'Requiring immediate action', definitionVi: 'Khẩn cấp', example: 'This is an urgent matter.', order: 76 },
        { word: 'Important', phonetic: '/im-ˈpȯr-tənt/', definition: 'Of great significance', definitionVi: 'Quan trọng', example: 'This is very important.', order: 77 },
        { word: 'Critical', phonetic: '/ˈkri-ti-kəl/', definition: 'Of the greatest importance', definitionVi: 'Quan trọng', example: 'This is a critical decision.', order: 78 },
        { word: 'Essential', phonetic: '/i-ˈsen(t)-shəl/', definition: 'Absolutely necessary', definitionVi: 'Cần thiết', example: 'This is essential for success.', order: 79 },
        { word: 'Necessary', phonetic: '/ˈne-sə-ˌser-ē/', definition: 'Required to be done', definitionVi: 'Cần thiết', example: 'This is necessary for the project.', order: 80 },
        { word: 'Optional', phonetic: '/ˈäp-shə-nəl/', definition: 'Available to be chosen', definitionVi: 'Tùy chọn', example: 'This feature is optional.', order: 81 },
        { word: 'Requirement', phonetic: '/ri-ˈkwīr-mənt/', definition: 'A thing that is needed', definitionVi: 'Yêu cầu', example: 'Meet all requirements.', order: 82 },
        { word: 'Specification', phonetic: '/ˌspe-sə-fə-ˈkā-shən/', definition: 'A detailed description of requirements', definitionVi: 'Thông số kỹ thuật', example: 'Check the specifications.', order: 83 },
        { word: 'Standard', phonetic: '/ˈstan-dərd/', definition: 'A level of quality', definitionVi: 'Tiêu chuẩn', example: 'We maintain high standards.', order: 84 },
        { word: 'Criteria', phonetic: '/krī-ˈtir-ē-ə/', definition: 'Principles or standards by which something is judged', definitionVi: 'Tiêu chí', example: 'Meet all criteria.', order: 85 },
        { word: 'Performance', phonetic: '/pər-ˈfȯr-mən(t)s/', definition: 'The action of carrying out a task', definitionVi: 'Hiệu suất', example: 'Performance improved this quarter.', order: 86 },
        { word: 'Efficiency', phonetic: '/i-ˈfi-shən-sē/', definition: 'The state of achieving maximum productivity', definitionVi: 'Hiệu quả', example: 'Improve efficiency.', order: 87 },
        { word: 'Productivity', phonetic: '/ˌprä-ˌdək-ˈti-və-tē/', definition: 'The effectiveness of productive effort', definitionVi: 'Năng suất', example: 'Productivity increased.', order: 88 },
        { word: 'Competitive', phonetic: '/kəm-ˈpe-tə-tiv/', definition: 'Relating to or characterized by competition', definitionVi: 'Cạnh tranh', example: 'We have competitive prices.', order: 89 },
        { word: 'Competition', phonetic: '/ˌkäm-pə-ˈti-shən/', definition: 'The activity of competing', definitionVi: 'Cạnh tranh', example: 'The competition is fierce.', order: 90 },
        { word: 'Advantage', phonetic: '/əd-ˈvan-tij/', definition: 'A condition giving greater opportunity', definitionVi: 'Lợi thế', example: 'We have a competitive advantage.', order: 91 },
        { word: 'Disadvantage', phonetic: '/ˌdis-əd-ˈvan-tij/', definition: 'An unfavorable circumstance', definitionVi: 'Bất lợi', example: 'This is a disadvantage.', order: 92 },
        { word: 'Benefit', phonetic: '/ˈbe-nə-ˌfit/', definition: 'An advantage or profit', definitionVi: 'Lợi ích', example: 'This offers many benefits.', order: 93 },
        { word: 'Drawback', phonetic: '/ˈdrȯ-ˌbak/', definition: 'A disadvantage', definitionVi: 'Nhược điểm', example: 'The main drawback is cost.', order: 94 },
        { word: 'Pros and cons', phonetic: '/ˈprōz ənd ˈkänz/', definition: 'Advantages and disadvantages', definitionVi: 'Ưu và nhược điểm', example: 'Consider the pros and cons.', order: 95 },
        { word: 'Analysis', phonetic: '/ə-ˈna-lə-səs/', definition: 'Detailed examination of something', definitionVi: 'Phân tích', example: 'The analysis revealed issues.', order: 96 },
        { word: 'Report', phonetic: '/ri-ˈpȯrt/', definition: 'A spoken or written account', definitionVi: 'Báo cáo', example: 'Submit the report by Friday.', order: 97 },
        { word: 'Data', phonetic: '/ˈdā-tə/', definition: 'Facts and statistics collected together', definitionVi: 'Dữ liệu', example: 'We need more data.', order: 98 },
        { word: 'Information', phonetic: '/ˌin-fər-ˈmā-shən/', definition: 'Facts provided or learned', definitionVi: 'Thông tin', example: 'We need more information.', order: 99 },
        { word: 'Statistics', phonetic: '/stə-ˈtis-tiks/', definition: 'The practice of collecting and analyzing numerical data', definitionVi: 'Thống kê', example: 'The statistics show growth.', order: 100 },
      ],
      'TOEIC Office & Workplace': [
        { word: 'Colleague', phonetic: '/ˈkä-ˌlēg/', definition: 'A person with whom one works', definitionVi: 'Đồng nghiệp', example: 'My colleague helped me with the project.', order: 1 },
        { word: 'Supervisor', phonetic: '/ˈsü-pər-ˌvī-zər/', definition: 'A person who supervises a person or activity', definitionVi: 'Người giám sát', example: 'I need to speak with my supervisor.', order: 2 },
        { word: 'Subordinate', phonetic: '/sə-ˈbȯr-də-nət/', definition: 'A person under the authority or control of another', definitionVi: 'Cấp dưới', example: 'He manages five subordinates.', order: 3 },
        { word: 'Appointment', phonetic: '/ə-ˈpȯint-mənt/', definition: 'An arrangement to meet someone at a particular time', definitionVi: 'Cuộc hẹn', example: 'I have an appointment at 2 PM.', order: 4 },
        { word: 'Schedule', phonetic: '/ˈske-jəl/', definition: 'A plan for carrying out a process or procedure', definitionVi: 'Lịch trình', example: 'Check my schedule for availability.', order: 5 },
        { word: 'Conference', phonetic: '/ˈkän-fərn(t)s/', definition: 'A formal meeting for discussion', definitionVi: 'Hội nghị', example: 'The conference starts at 9 AM.', order: 6 },
        { word: 'Agenda', phonetic: '/ə-ˈjen-də/', definition: 'A list of items to be discussed at a meeting', definitionVi: 'Chương trình nghị sự', example: 'The agenda includes three main topics.', order: 7 },
        { word: 'Memorandum', phonetic: '/ˌme-mə-ˈran-dəm/', definition: 'A written message in business or diplomacy', definitionVi: 'Bản ghi nhớ', example: 'Send a memorandum to all staff.', order: 8 },
        { word: 'Resume', phonetic: '/ˈrez-ə-ˌmā/', definition: 'A brief account of a person\'s education and previous employment', definitionVi: 'Sơ yếu lý lịch', example: 'Please submit your resume.', order: 9 },
        { word: 'Vacancy', phonetic: '/ˈvā-kən-sē/', definition: 'An unoccupied position or job', definitionVi: 'Vị trí tuyển dụng', example: 'There is a vacancy in the sales department.', order: 10 },
        { word: 'Manager', phonetic: '/ˈma-ni-jər/', definition: 'A person responsible for controlling or administering an organization', definitionVi: 'Người quản lý', example: 'The manager approved the request.', order: 11 },
        { word: 'Director', phonetic: '/də-ˈrek-tər/', definition: 'A person in charge of an organization', definitionVi: 'Giám đốc', example: 'The director made the decision.', order: 12 },
        { word: 'Executive', phonetic: '/ig-ˈze-kyə-tiv/', definition: 'A person with senior managerial responsibility', definitionVi: 'Điều hành', example: 'The executive team met today.', order: 13 },
        { word: 'Secretary', phonetic: '/ˈse-krə-ˌter-ē/', definition: 'A person employed to assist with correspondence', definitionVi: 'Thư ký', example: 'The secretary scheduled the meeting.', order: 14 },
        { word: 'Assistant', phonetic: '/ə-ˈsis-tənt/', definition: 'A person who helps in particular work', definitionVi: 'Trợ lý', example: 'My assistant will help you.', order: 15 },
        { word: 'Receptionist', phonetic: '/ri-ˈsep-shə-nəst/', definition: 'A person who greets visitors', definitionVi: 'Lễ tân', example: 'The receptionist answered the phone.', order: 16 },
        { word: 'Employee', phonetic: '/im-ˈplȯi-ē/', definition: 'A person employed for wages or salary', definitionVi: 'Nhân viên', example: 'All employees must attend.', order: 17 },
        { word: 'Employer', phonetic: '/im-ˈplȯi-ər/', definition: 'A person or organization that employs people', definitionVi: 'Người sử dụng lao động', example: 'My employer is very supportive.', order: 18 },
        { word: 'Staff', phonetic: '/ˈstaf/', definition: 'All the people employed by an organization', definitionVi: 'Nhân viên', example: 'The staff meeting is at 3 PM.', order: 19 },
        { word: 'Team', phonetic: '/ˈtēm/', definition: 'A group of people working together', definitionVi: 'Đội nhóm', example: 'Our team is very productive.', order: 20 },
        { word: 'Department', phonetic: '/di-ˈpärt-mənt/', definition: 'A division of a large organization', definitionVi: 'Phòng ban', example: 'The sales department is expanding.', order: 21 },
        { word: 'Division', phonetic: '/də-ˈvi-zhən/', definition: 'A section of an organization', definitionVi: 'Bộ phận', example: 'The marketing division is successful.', order: 22 },
        { word: 'Branch', phonetic: '/ˈbranch/', definition: 'A division of a business', definitionVi: 'Chi nhánh', example: 'We opened a new branch.', order: 23 },
        { word: 'Office', phonetic: '/ˈä-fəs/', definition: 'A room or building where business is conducted', definitionVi: 'Văn phòng', example: 'The office is closed on weekends.', order: 24 },
        { word: 'Workspace', phonetic: '/ˈwərk-ˌspās/', definition: 'An area used for work', definitionVi: 'Không gian làm việc', example: 'Each employee has a workspace.', order: 25 },
        { word: 'Desk', phonetic: '/ˈdesk/', definition: 'A piece of furniture with a flat top for writing', definitionVi: 'Bàn làm việc', example: 'My desk is organized.', order: 26 },
        { word: 'Computer', phonetic: '/kəm-ˈpyü-tər/', definition: 'An electronic device for storing and processing data', definitionVi: 'Máy tính', example: 'The computer is slow today.', order: 27 },
        { word: 'Printer', phonetic: '/ˈprin-tər/', definition: 'A machine for printing documents', definitionVi: 'Máy in', example: 'The printer is out of paper.', order: 28 },
        { word: 'Copier', phonetic: '/ˈkä-pē-ər/', definition: 'A machine that makes copies of documents', definitionVi: 'Máy photocopy', example: 'Use the copier in the hallway.', order: 29 },
        { word: 'Fax', phonetic: '/ˈfaks/', definition: 'A machine for sending documents electronically', definitionVi: 'Fax', example: 'Send the document by fax.', order: 30 },
        { word: 'Scanner', phonetic: '/ˈska-nər/', definition: 'A device that converts documents to digital format', definitionVi: 'Máy quét', example: 'Scan the document with the scanner.', order: 31 },
        { word: 'Telephone', phonetic: '/ˈte-lə-ˌfōn/', definition: 'A device for transmitting sound', definitionVi: 'Điện thoại', example: 'Answer the telephone, please.', order: 32 },
        { word: 'Phone', phonetic: '/ˈfōn/', definition: 'A telephone', definitionVi: 'Điện thoại', example: 'Call me on my phone.', order: 33 },
        { word: 'Email', phonetic: '/ˈē-ˌmāl/', definition: 'Messages distributed by electronic means', definitionVi: 'Email', example: 'Check your email regularly.', order: 34 },
        { word: 'Message', phonetic: '/ˈme-sij/', definition: 'A verbal or written communication', definitionVi: 'Tin nhắn', example: 'I left you a message.', order: 35 },
        { word: 'Memo', phonetic: '/ˈme-mō/', definition: 'A written message in business', definitionVi: 'Bản ghi nhớ', example: 'Read the memo from management.', order: 36 },
        { word: 'Letter', phonetic: '/ˈle-tər/', definition: 'A written message', definitionVi: 'Thư', example: 'Send a letter to the client.', order: 37 },
        { word: 'Document', phonetic: '/ˈdä-kyə-mənt/', definition: 'A piece of written or printed information', definitionVi: 'Tài liệu', example: 'Review the document carefully.', order: 38 },
        { word: 'File', phonetic: '/ˈfīl/', definition: 'A collection of data stored together', definitionVi: 'Tệp tin', example: 'Save the file on your computer.', order: 39 },
        { word: 'Folder', phonetic: '/ˈfōl-dər/', definition: 'A container for organizing files', definitionVi: 'Thư mục', example: 'Create a new folder.', order: 40 },
        { word: 'Paper', phonetic: '/ˈpā-pər/', definition: 'Material manufactured in thin sheets', definitionVi: 'Giấy', example: 'We need more paper.', order: 41 },
        { word: 'Pen', phonetic: '/ˈpen/', definition: 'An instrument for writing', definitionVi: 'Bút', example: 'Do you have a pen?', order: 42 },
        { word: 'Pencil', phonetic: '/ˈpen(t)-səl/', definition: 'An instrument for writing or drawing', definitionVi: 'Bút chì', example: 'Use a pencil for notes.', order: 43 },
        { word: 'Notebook', phonetic: '/ˈnōt-ˌbuk/', definition: 'A book for writing notes', definitionVi: 'Sổ ghi chép', example: 'Take notes in your notebook.', order: 44 },
        { word: 'Calendar', phonetic: '/ˈka-lən-dər/', definition: 'A chart showing days and months', definitionVi: 'Lịch', example: 'Check the calendar for dates.', order: 45 },
        { word: 'Meeting', phonetic: '/ˈmē-tiŋ/', definition: 'A gathering of people for discussion', definitionVi: 'Cuộc họp', example: 'We have a meeting at 3 PM.', order: 46 },
        { word: 'Presentation', phonetic: '/ˌpre-zən-ˈtā-shən/', definition: 'A formal talk or demonstration', definitionVi: 'Bài thuyết trình', example: 'She gave a great presentation.', order: 47 },
        { word: 'Seminar', phonetic: '/ˈse-mə-ˌnär/', definition: 'A conference or meeting for discussion', definitionVi: 'Hội thảo', example: 'Attend the seminar next week.', order: 48 },
        { word: 'Workshop', phonetic: '/ˈwərk-ˌshäp/', definition: 'A meeting for discussion or activity', definitionVi: 'Hội thảo', example: 'The workshop was informative.', order: 49 },
        { word: 'Training', phonetic: '/ˈtrā-niŋ/', definition: 'The action of teaching a skill', definitionVi: 'Đào tạo', example: 'Complete the training program.', order: 50 },
        { word: 'Workshop', phonetic: '/ˈwərk-ˌshäp/', definition: 'A meeting for discussion or activity', definitionVi: 'Hội thảo', example: 'The workshop was informative.', order: 51 },
        { word: 'Seminar', phonetic: '/ˈse-mə-ˌnär/', definition: 'A conference or meeting for discussion', definitionVi: 'Hội thảo', example: 'Attend the seminar next week.', order: 52 },
        { word: 'Discussion', phonetic: '/di-ˈskə-shən/', definition: 'The action of talking about something', definitionVi: 'Thảo luận', example: 'We had a productive discussion.', order: 53 },
        { word: 'Debate', phonetic: '/di-ˈbāt/', definition: 'A formal discussion on a topic', definitionVi: 'Tranh luận', example: 'The debate was intense.', order: 54 },
        { word: 'Negotiation', phonetic: '/ni-ˌgō-shē-ˈā-shən/', definition: 'Discussion aimed at reaching an agreement', definitionVi: 'Đàm phán', example: 'The negotiation was successful.', order: 55 },
        { word: 'Agreement', phonetic: '/ə-ˈgrē-mənt/', definition: 'A negotiated arrangement', definitionVi: 'Thỏa thuận', example: 'We reached an agreement.', order: 56 },
        { word: 'Contract', phonetic: '/ˈkän-ˌtrakt/', definition: 'A written or spoken agreement', definitionVi: 'Hợp đồng', example: 'The contract will be signed next week.', order: 57 },
        { word: 'Deal', phonetic: '/ˈdēl/', definition: 'An agreement or arrangement', definitionVi: 'Thỏa thuận', example: 'We closed the deal.', order: 58 },
        { word: 'Partnership', phonetic: '/ˈpärt-nər-ˌship/', definition: 'A business relationship', definitionVi: 'Quan hệ đối tác', example: 'We formed a partnership.', order: 59 },
        { word: 'Collaboration', phonetic: '/kə-ˌla-bə-ˈrā-shən/', definition: 'The action of working together', definitionVi: 'Hợp tác', example: 'The collaboration was successful.', order: 60 },
        { word: 'Cooperation', phonetic: '/kō-ˌä-pə-ˈrā-shən/', definition: 'The action of working together', definitionVi: 'Hợp tác', example: 'We need your cooperation.', order: 61 },
        { word: 'Communication', phonetic: '/kə-ˌmyü-nə-ˈkā-shən/', definition: 'The imparting of information', definitionVi: 'Giao tiếp', example: 'Good communication is essential.', order: 62 },
        { word: 'Correspondence', phonetic: '/ˌkȯr-ə-ˈspän-dən(t)s/', definition: 'Communication by exchanging letters', definitionVi: 'Thư từ', example: 'Keep all correspondence.', order: 63 },
        { word: 'Feedback', phonetic: '/ˈfēd-ˌbak/', definition: 'Information about reactions to something', definitionVi: 'Phản hồi', example: 'We received positive feedback.', order: 64 },
        { word: 'Response', phonetic: '/ri-ˈspän(t)s/', definition: 'A reaction to something', definitionVi: 'Phản hồi', example: 'We await your response.', order: 65 },
        { word: 'Reply', phonetic: '/ri-ˈplī/', definition: 'A response to something', definitionVi: 'Trả lời', example: 'Please reply by Friday.', order: 66 },
        { word: 'Answer', phonetic: '/ˈan(t)-sər/', definition: 'A response to a question', definitionVi: 'Câu trả lời', example: 'Do you have an answer?', order: 67 },
        { word: 'Question', phonetic: '/ˈkwes-chən/', definition: 'A sentence worded to elicit information', definitionVi: 'Câu hỏi', example: 'Do you have any questions?', order: 68 },
        { word: 'Inquiry', phonetic: '/in-ˈkwīr-ē/', definition: 'An act of asking for information', definitionVi: 'Yêu cầu', example: 'We received an inquiry.', order: 69 },
        { word: 'Request', phonetic: '/ri-ˈkwest/', definition: 'An act of asking for something', definitionVi: 'Yêu cầu', example: 'Submit your request here.', order: 70 },
        { word: 'Demand', phonetic: '/di-ˈmand/', definition: 'An insistent request', definitionVi: 'Yêu cầu', example: 'There is high demand for this.', order: 71 },
        { word: 'Requirement', phonetic: '/ri-ˈkwīr-mənt/', definition: 'A thing that is needed', definitionVi: 'Yêu cầu', example: 'Meet all requirements.', order: 72 },
        { word: 'Need', phonetic: '/ˈnēd/', definition: 'A thing that is wanted or required', definitionVi: 'Nhu cầu', example: 'We need more staff.', order: 73 },
        { word: 'Supply', phonetic: '/sə-ˈplī/', definition: 'A stock of something available', definitionVi: 'Cung cấp', example: 'We have a good supply.', order: 74 },
        { word: 'Resource', phonetic: '/ˈrē-ˌsȯrs/', definition: 'A stock or supply of materials', definitionVi: 'Tài nguyên', example: 'We need more resources.', order: 75 },
        { word: 'Material', phonetic: '/mə-ˈtir-ē-əl/', definition: 'The matter from which something is made', definitionVi: 'Vật liệu', example: 'We need more materials.', order: 76 },
        { word: 'Equipment', phonetic: '/i-ˈkwip-mənt/', definition: 'The necessary items for a purpose', definitionVi: 'Thiết bị', example: 'The equipment needs maintenance.', order: 77 },
        { word: 'Tool', phonetic: '/ˈtül/', definition: 'A device used to carry out a function', definitionVi: 'Công cụ', example: 'This is a useful tool.', order: 78 },
        { word: 'Facility', phonetic: '/fə-ˈsi-lə-tē/', definition: 'A place or building for a particular activity', definitionVi: 'Cơ sở', example: 'The facility is modern.', order: 79 },
        { word: 'Building', phonetic: '/ˈbil-diŋ/', definition: 'A structure with a roof and walls', definitionVi: 'Tòa nhà', example: 'The building is new.', order: 80 },
        { word: 'Floor', phonetic: '/ˈflȯr/', definition: 'A level of a building', definitionVi: 'Tầng', example: 'Our office is on the third floor.', order: 81 },
        { word: 'Room', phonetic: '/ˈrüm/', definition: 'A space enclosed by walls', definitionVi: 'Phòng', example: 'The meeting room is available.', order: 82 },
        { word: 'Hallway', phonetic: '/ˈhȯl-ˌwā/', definition: 'A corridor in a building', definitionVi: 'Hành lang', example: 'The hallway is wide.', order: 83 },
        { word: 'Elevator', phonetic: '/ˈe-lə-ˌvā-tər/', definition: 'A platform for moving people between floors', definitionVi: 'Thang máy', example: 'Take the elevator to the 10th floor.', order: 84 },
        { word: 'Stairs', phonetic: '/ˈsterz/', definition: 'A series of steps', definitionVi: 'Cầu thang', example: 'Use the stairs for exercise.', order: 85 },
        { word: 'Parking', phonetic: '/ˈpär-kiŋ/', definition: 'The action of parking a vehicle', definitionVi: 'Đỗ xe', example: 'Parking is available.', order: 86 },
        { word: 'Security', phonetic: '/si-ˈkyu̇r-ə-tē/', definition: 'The state of being protected', definitionVi: 'An ninh', example: 'Security is tight here.', order: 87 },
        { word: 'Safety', phonetic: '/ˈsāf-tē/', definition: 'The condition of being protected', definitionVi: 'An toàn', example: 'Safety is our priority.', order: 88 },
        { word: 'Health', phonetic: '/ˈhelth/', definition: 'The state of being free from illness', definitionVi: 'Sức khỏe', example: 'Employee health is important.', order: 89 },
        { word: 'Welfare', phonetic: '/ˈwel-ˌfer/', definition: 'The health and happiness of people', definitionVi: 'Phúc lợi', example: 'We care about employee welfare.', order: 90 },
        { word: 'Benefit', phonetic: '/ˈbe-nə-ˌfit/', definition: 'An advantage or profit', definitionVi: 'Lợi ích', example: 'This offers many benefits.', order: 91 },
        { word: 'Insurance', phonetic: '/in-ˈshu̇r-ən(t)s/', definition: 'A contract providing compensation', definitionVi: 'Bảo hiểm', example: 'We have health insurance.', order: 92 },
        { word: 'Retirement', phonetic: '/ri-ˈtīr-mənt/', definition: 'The action of leaving employment', definitionVi: 'Nghỉ hưu', example: 'He is planning for retirement.', order: 93 },
        { word: 'Pension', phonetic: '/ˈpen(t)-shən/', definition: 'A regular payment made after retirement', definitionVi: 'Lương hưu', example: 'The pension plan is good.', order: 94 },
        { word: 'Vacation', phonetic: '/vā-ˈkā-shən/', definition: 'A period of time away from work', definitionVi: 'Kỳ nghỉ', example: 'I\'m taking a vacation next month.', order: 95 },
        { word: 'Holiday', phonetic: '/ˈhä-lə-ˌdā/', definition: 'A day of festivity or recreation', definitionVi: 'Ngày lễ', example: 'Monday is a holiday.', order: 96 },
        { word: 'Leave', phonetic: '/ˈlēv/', definition: 'Time away from work', definitionVi: 'Nghỉ phép', example: 'I need to take leave.', order: 97 },
        { word: 'Absence', phonetic: '/ˈab-sən(t)s/', definition: 'The state of being away', definitionVi: 'Vắng mặt', example: 'Report your absence in advance.', order: 98 },
        { word: 'Attendance', phonetic: '/ə-ˈten-dən(t)s/', definition: 'The action of being present', definitionVi: 'Sự có mặt', example: 'Attendance is required.', order: 99 },
        { word: 'Punctuality', phonetic: '/ˌpəŋk-chə-ˈwa-lə-tē/', definition: 'The quality of being on time', definitionVi: 'Đúng giờ', example: 'Punctuality is important.', order: 100 },
      ],
      'TOEIC Finance & Banking': [
        { word: 'Account', phonetic: '/ə-ˈkau̇nt/', definition: 'A record of financial transactions', definitionVi: 'Tài khoản', example: 'I opened a savings account.', order: 1 },
        { word: 'Balance', phonetic: '/ˈba-lən(t)s/', definition: 'The amount of money in an account', definitionVi: 'Số dư', example: 'Check your account balance online.', order: 2 },
        { word: 'Deposit', phonetic: '/di-ˈpä-zət/', definition: 'A sum of money placed in an account', definitionVi: 'Gửi tiền, tiền gửi', example: 'Make a deposit at the bank.', order: 3 },
        { word: 'Withdrawal', phonetic: '/wiᵺ-ˈdrȯ(-ə)l/', definition: 'The action of withdrawing money', definitionVi: 'Rút tiền', example: 'There is a fee for ATM withdrawals.', order: 4 },
        { word: 'Interest', phonetic: '/ˈin-tər-əst/', definition: 'Money paid regularly at a particular rate for the use of money lent', definitionVi: 'Lãi suất', example: 'The interest rate is 3% per year.', order: 5 },
        { word: 'Loan', phonetic: '/ˈlōn/', definition: 'A thing that is borrowed, especially a sum of money', definitionVi: 'Khoản vay', example: 'I applied for a home loan.', order: 6 },
        { word: 'Mortgage', phonetic: '/ˈmȯr-gij/', definition: 'A loan to buy property', definitionVi: 'Thế chấp', example: 'We got a mortgage for our house.', order: 7 },
        { word: 'Credit', phonetic: '/ˈkre-dit/', definition: 'The ability to obtain goods or services before payment', definitionVi: 'Tín dụng', example: 'I have good credit history.', order: 8 },
        { word: 'Debit', phonetic: '/ˈde-bət/', definition: 'A payment made or owed', definitionVi: 'Ghi nợ', example: 'The debit card was declined.', order: 9 },
        { word: 'Transaction', phonetic: '/tran-ˈzak-shən/', definition: 'An instance of buying or selling', definitionVi: 'Giao dịch', example: 'Complete the transaction online.', order: 10 },
        { word: 'Bank', phonetic: '/ˈbaŋk/', definition: 'An institution for receiving and lending money', definitionVi: 'Ngân hàng', example: 'I went to the bank today.', order: 11 },
        { word: 'Savings', phonetic: '/ˈsā-viŋz/', definition: 'Money saved for future use', definitionVi: 'Tiết kiệm', example: 'I have savings in the bank.', order: 12 },
        { word: 'Checking account', phonetic: '/ˈche-kiŋ ə-ˈkau̇nt/', definition: 'A bank account from which money can be withdrawn', definitionVi: 'Tài khoản vãng lai', example: 'Open a checking account.', order: 13 },
        { word: 'Savings account', phonetic: '/ˈsā-viŋz ə-ˈkau̇nt/', definition: 'A bank account that earns interest', definitionVi: 'Tài khoản tiết kiệm', example: 'I have a savings account.', order: 14 },
        { word: 'ATM', phonetic: '/ˌā-ˌtē-ˈem/', definition: 'Automated Teller Machine', definitionVi: 'Máy rút tiền tự động', example: 'Withdraw money from the ATM.', order: 15 },
        { word: 'Check', phonetic: '/ˈchek/', definition: 'A written order to pay money', definitionVi: 'Séc', example: 'Write a check for the amount.', order: 16 },
        { word: 'Cash', phonetic: '/ˈkash/', definition: 'Money in coins or notes', definitionVi: 'Tiền mặt', example: 'Pay in cash or by card.', order: 17 },
        { word: 'Currency', phonetic: '/ˈkər-ən(t)-sē/', definition: 'A system of money in general use', definitionVi: 'Tiền tệ', example: 'The currency exchange rate changed.', order: 18 },
        { word: 'Dollar', phonetic: '/ˈdä-lər/', definition: 'The basic monetary unit of the US', definitionVi: 'Đô la', example: 'The price is 100 dollars.', order: 19 },
        { word: 'Euro', phonetic: '/ˈyu̇r-ō/', definition: 'The basic monetary unit of the EU', definitionVi: 'Euro', example: 'Pay in euros.', order: 20 },
        { word: 'Yen', phonetic: '/ˈyen/', definition: 'The basic monetary unit of Japan', definitionVi: 'Yên', example: 'The price is 1000 yen.', order: 21 },
        { word: 'Exchange rate', phonetic: '/iks-ˈchānj ˈrāt/', definition: 'The value of one currency for another', definitionVi: 'Tỷ giá hối đoái', example: 'Check the exchange rate.', order: 22 },
        { word: 'Transfer', phonetic: '/ˈtran(t)s-ˌfər/', definition: 'Move money from one account to another', definitionVi: 'Chuyển khoản', example: 'Transfer money to my account.', order: 23 },
        { word: 'Wire transfer', phonetic: '/ˈwīr ˈtran(t)s-ˌfər/', definition: 'An electronic transfer of funds', definitionVi: 'Chuyển khoản điện tử', example: 'Send a wire transfer.', order: 24 },
        { word: 'Fee', phonetic: '/ˈfē/', definition: 'A payment made for a service', definitionVi: 'Phí', example: 'There is a transaction fee.', order: 25 },
        { word: 'Charge', phonetic: '/ˈchärj/', definition: 'A price asked for goods or services', definitionVi: 'Phí', example: 'There is no charge for this.', order: 26 },
        { word: 'Amount', phonetic: '/ə-ˈmau̇nt/', definition: 'A quantity of something', definitionVi: 'Số tiền', example: 'Enter the amount here.', order: 27 },
        { word: 'Sum', phonetic: '/ˈsəm/', definition: 'An amount of money', definitionVi: 'Tổng số', example: 'The sum is correct.', order: 28 },
        { word: 'Total', phonetic: '/ˈtō-təl/', definition: 'The whole amount', definitionVi: 'Tổng cộng', example: 'The total is $500.', order: 29 },
        { word: 'Payment', phonetic: '/ˈpā-mənt/', definition: 'The action of paying money', definitionVi: 'Thanh toán', example: 'Payment is due next week.', order: 30 },
        { word: 'Bill', phonetic: '/ˈbil/', definition: 'A statement of money owed', definitionVi: 'Hóa đơn', example: 'Pay the bill by Friday.', order: 31 },
        { word: 'Statement', phonetic: '/ˈstāt-mənt/', definition: 'A summary of account activity', definitionVi: 'Bảng sao kê', example: 'Check your bank statement.', order: 32 },
        { word: 'Balance sheet', phonetic: '/ˈba-lən(t)s ˈshēt/', definition: 'A statement of assets and liabilities', definitionVi: 'Bảng cân đối kế toán', example: 'Review the balance sheet.', order: 33 },
        { word: 'Financial', phonetic: '/fə-ˈnan(t)-shəl/', definition: 'Relating to finance', definitionVi: 'Tài chính', example: 'We need financial advice.', order: 34 },
        { word: 'Finance', phonetic: '/ˈfī-ˌnan(t)s/', definition: 'The management of money', definitionVi: 'Tài chính', example: 'He works in finance.', order: 35 },
        { word: 'Banking', phonetic: '/ˈbaŋ-kiŋ/', definition: 'The business of operating a bank', definitionVi: 'Ngân hàng', example: 'She works in banking.', order: 36 },
        { word: 'Investment', phonetic: '/in-ˈvest-mənt/', definition: 'The action of investing money', definitionVi: 'Đầu tư', example: 'This is a good investment.', order: 37 },
        { word: 'Investor', phonetic: '/in-ˈves-tər/', definition: 'A person who invests money', definitionVi: 'Nhà đầu tư', example: 'The investor was pleased.', order: 38 },
        { word: 'Invest', phonetic: '/in-ˈvest/', definition: 'Put money into financial schemes', definitionVi: 'Đầu tư', example: 'Invest in stocks.', order: 39 },
        { word: 'Stock', phonetic: '/ˈstäk/', definition: 'Shares of a company', definitionVi: 'Cổ phiếu', example: 'The stock price rose.', order: 40 },
        { word: 'Share', phonetic: '/ˈsher/', definition: 'A unit of ownership in a company', definitionVi: 'Cổ phần', example: 'Buy shares in the company.', order: 41 },
        { word: 'Bond', phonetic: '/ˈbänd/', definition: 'A fixed income investment', definitionVi: 'Trái phiếu', example: 'Government bonds are safe.', order: 42 },
        { word: 'Mutual fund', phonetic: '/ˈmyü-chə-wəl ˈfənd/', definition: 'An investment program funded by shareholders', definitionVi: 'Quỹ tương hỗ', example: 'Invest in a mutual fund.', order: 43 },
        { word: 'Portfolio', phonetic: '/pȯrt-ˈfō-lē-ˌō/', definition: 'A range of investments held', definitionVi: 'Danh mục đầu tư', example: 'Diversify your portfolio.', order: 44 },
        { word: 'Diversify', phonetic: '/də-ˈvər-sə-ˌfī/', definition: 'Vary investments to reduce risk', definitionVi: 'Đa dạng hóa', example: 'Diversify your investments.', order: 45 },
        { word: 'Return', phonetic: '/ri-ˈtərn/', definition: 'Profit from an investment', definitionVi: 'Lợi nhuận', example: 'The return was 10%.', order: 46 },
        { word: 'Yield', phonetic: '/ˈyēld/', definition: 'The income return on an investment', definitionVi: 'Lợi suất', example: 'The yield is attractive.', order: 47 },
        { word: 'Dividend', phonetic: '/ˈdi-və-ˌdend/', definition: 'A sum of money paid to shareholders', definitionVi: 'Cổ tức', example: 'The company pays dividends.', order: 48 },
        { word: 'Capital', phonetic: '/ˈka-pə-təl/', definition: 'Wealth in the form of money', definitionVi: 'Vốn', example: 'We need more capital.', order: 49 },
        { word: 'Asset', phonetic: '/ˈa-ˌset/', definition: 'A useful or valuable thing', definitionVi: 'Tài sản', example: 'The company\'s assets are valuable.', order: 50 },
        { word: 'Liability', phonetic: '/ˌlī-ə-ˈbi-lə-tē/', definition: 'The state of being responsible', definitionVi: 'Nghĩa vụ', example: 'The company has liabilities.', order: 51 },
        { word: 'Equity', phonetic: '/ˈe-kwə-tē/', definition: 'The value of shares', definitionVi: 'Vốn chủ sở hữu', example: 'The company has strong equity.', order: 52 },
        { word: 'Debt', phonetic: '/ˈdet/', definition: 'Something that is owed', definitionVi: 'Nợ', example: 'The company reduced its debt.', order: 53 },
        { word: 'Credit card', phonetic: '/ˈkre-dit ˈkärd/', definition: 'A card allowing purchase on credit', definitionVi: 'Thẻ tín dụng', example: 'Pay with a credit card.', order: 54 },
        { word: 'Debit card', phonetic: '/ˈde-bət ˈkärd/', definition: 'A card allowing direct payment', definitionVi: 'Thẻ ghi nợ', example: 'Use your debit card.', order: 55 },
        { word: 'ATM card', phonetic: '/ˌā-ˌtē-ˈem ˈkärd/', definition: 'A card for ATM transactions', definitionVi: 'Thẻ ATM', example: 'Insert your ATM card.', order: 56 },
        { word: 'PIN', phonetic: '/ˈpin/', definition: 'Personal Identification Number', definitionVi: 'Mã PIN', example: 'Enter your PIN.', order: 57 },
        { word: 'Online banking', phonetic: '/ˈän-ˌlīn ˈbaŋ-kiŋ/', definition: 'Banking services via the internet', definitionVi: 'Ngân hàng trực tuyến', example: 'Use online banking.', order: 58 },
        { word: 'Mobile banking', phonetic: '/ˈmō-ˌbīl ˈbaŋ-kiŋ/', definition: 'Banking services via mobile device', definitionVi: 'Ngân hàng di động', example: 'Download the mobile banking app.', order: 59 },
        { word: 'Account number', phonetic: '/ə-ˈkau̇nt ˈnəm-bər/', definition: 'A unique identifier for an account', definitionVi: 'Số tài khoản', example: 'Provide your account number.', order: 60 },
        { word: 'Routing number', phonetic: '/ˈrü-tiŋ ˈnəm-bər/', definition: 'A number identifying a financial institution', definitionVi: 'Số định tuyến', example: 'Enter the routing number.', order: 61 },
        { word: 'Overdraft', phonetic: '/ˈō-vər-ˌdraft/', definition: 'A deficit in a bank account', definitionVi: 'Thấu chi', example: 'Avoid an overdraft fee.', order: 62 },
        { word: 'Overdraft fee', phonetic: '/ˈō-vər-ˌdraft ˈfē/', definition: 'A charge for overdrawing an account', definitionVi: 'Phí thấu chi', example: 'There is an overdraft fee.', order: 63 },
        { word: 'Minimum balance', phonetic: '/ˈmi-nə-məm ˈba-lən(t)s/', definition: 'The lowest amount required in an account', definitionVi: 'Số dư tối thiểu', example: 'Maintain a minimum balance.', order: 64 },
        { word: 'Monthly fee', phonetic: '/ˈmən(t)th-lē ˈfē/', definition: 'A recurring charge each month', definitionVi: 'Phí hàng tháng', example: 'There is a monthly fee.', order: 65 },
        { word: 'Annual fee', phonetic: '/ˈan-yə-wəl ˈfē/', definition: 'A yearly charge', definitionVi: 'Phí hàng năm', example: 'The annual fee is $50.', order: 66 },
        { word: 'Interest rate', phonetic: '/ˈin-tər-əst ˈrāt/', definition: 'The percentage charged on loans', definitionVi: 'Lãi suất', example: 'The interest rate is 5%.', order: 67 },
        { word: 'APR', phonetic: '/ˌā-ˌpē-ˈär/', definition: 'Annual Percentage Rate', definitionVi: 'Lãi suất hàng năm', example: 'The APR is 12%.', order: 68 },
        { word: 'Principal', phonetic: '/ˈprin(t)-sə-pəl/', definition: 'The original sum of money', definitionVi: 'Gốc', example: 'Pay the principal and interest.', order: 69 },
        { word: 'Maturity', phonetic: '/mə-ˈchu̇r-ə-tē/', definition: 'The date when a loan is due', definitionVi: 'Đáo hạn', example: 'The maturity date is next year.', order: 70 },
        { word: 'Collateral', phonetic: '/kə-ˈla-tə-rəl/', definition: 'Property pledged as security', definitionVi: 'Tài sản thế chấp', example: 'The house is collateral.', order: 71 },
        { word: 'Guarantor', phonetic: '/ˌger-ən-ˈtȯr/', definition: 'A person who guarantees a loan', definitionVi: 'Người bảo lãnh', example: 'You need a guarantor.', order: 72 },
        { word: 'Credit score', phonetic: '/ˈkre-dit ˈskȯr/', definition: 'A number representing creditworthiness', definitionVi: 'Điểm tín dụng', example: 'Check your credit score.', order: 73 },
        { word: 'Credit report', phonetic: '/ˈkre-dit ri-ˈpȯrt/', definition: 'A detailed record of credit history', definitionVi: 'Báo cáo tín dụng', example: 'Review your credit report.', order: 74 },
        { word: 'Credit history', phonetic: '/ˈkre-dit ˈhis-t(ə-)rē/', definition: 'A record of past borrowing', definitionVi: 'Lịch sử tín dụng', example: 'You have good credit history.', order: 75 },
        { word: 'Credit limit', phonetic: '/ˈkre-dit ˈli-mət/', definition: 'The maximum amount that can be borrowed', definitionVi: 'Hạn mức tín dụng', example: 'Your credit limit is $5000.', order: 76 },
        { word: 'Available credit', phonetic: '/ə-ˈvā-lə-bəl ˈkre-dit/', definition: 'The amount of credit remaining', definitionVi: 'Hạn mức còn lại', example: 'Check your available credit.', order: 77 },
        { word: 'Credit line', phonetic: '/ˈkre-dit ˈlīn/', definition: 'A pre-approved amount of credit', definitionVi: 'Hạn mức tín dụng', example: 'You have a credit line.', order: 78 },
        { word: 'Approval', phonetic: '/ə-ˈprü-vəl/', definition: 'The action of accepting something', definitionVi: 'Phê duyệt', example: 'We received approval.', order: 79 },
        { word: 'Application', phonetic: '/ˌa-plə-ˈkā-shən/', definition: 'A formal request', definitionVi: 'Đơn đăng ký', example: 'Submit your application.', order: 80 },
        { word: 'Approved', phonetic: '/ə-ˈprüvd/', definition: 'Accepted or authorized', definitionVi: 'Được phê duyệt', example: 'Your loan is approved.', order: 81 },
        { word: 'Rejected', phonetic: '/ri-ˈjek-təd/', definition: 'Not accepted', definitionVi: 'Bị từ chối', example: 'The application was rejected.', order: 82 },
        { word: 'Pending', phonetic: '/ˈpen-diŋ/', definition: 'Awaiting decision', definitionVi: 'Đang chờ', example: 'Your application is pending.', order: 83 },
        { word: 'Process', phonetic: '/ˈprä-ˌses/', definition: 'A series of actions', definitionVi: 'Quy trình', example: 'The process takes time.', order: 84 },
        { word: 'Procedure', phonetic: '/prə-ˈsē-jər/', definition: 'An established way of doing something', definitionVi: 'Thủ tục', example: 'Follow the procedure.', order: 85 },
        { word: 'Requirement', phonetic: '/ri-ˈkwīr-mənt/', definition: 'A thing that is needed', definitionVi: 'Yêu cầu', example: 'Meet all requirements.', order: 86 },
        { word: 'Document', phonetic: '/ˈdä-kyə-mənt/', definition: 'A piece of written information', definitionVi: 'Tài liệu', example: 'Submit the required documents.', order: 87 },
        { word: 'Proof', phonetic: '/ˈprüf/', definition: 'Evidence establishing a fact', definitionVi: 'Bằng chứng', example: 'Provide proof of income.', order: 88 },
        { word: 'Income', phonetic: '/ˈin-ˌkəm/', definition: 'Money received regularly', definitionVi: 'Thu nhập', example: 'Report your income.', order: 89 },
        { word: 'Salary', phonetic: '/ˈsa-lə-rē/', definition: 'A fixed regular payment', definitionVi: 'Lương', example: 'My salary is $5000 per month.', order: 90 },
        { word: 'Wage', phonetic: '/ˈwāj/', definition: 'A fixed regular payment', definitionVi: 'Tiền lương', example: 'The wage is competitive.', order: 91 },
        { word: 'Earnings', phonetic: '/ˈər-niŋz/', definition: 'Money obtained in return for labor', definitionVi: 'Thu nhập', example: 'Report your earnings.', order: 92 },
        { word: 'Tax', phonetic: '/ˈtaks/', definition: 'A compulsory contribution to state revenue', definitionVi: 'Thuế', example: 'Pay your taxes on time.', order: 93 },
        { word: 'Tax return', phonetic: '/ˈtaks ri-ˈtərn/', definition: 'A form declaring income for tax purposes', definitionVi: 'Khai thuế', example: 'File your tax return.', order: 94 },
        { word: 'Deduction', phonetic: '/di-ˈdək-shən/', definition: 'An amount subtracted from income', definitionVi: 'Khấu trừ', example: 'Claim tax deductions.', order: 95 },
        { word: 'Refund', phonetic: '/ˈrē-ˌfənd/', definition: 'Money returned to a purchaser', definitionVi: 'Hoàn tiền', example: 'Request a tax refund.', order: 96 },
        { word: 'Audit', phonetic: '/ˈȯ-dət/', definition: 'An official inspection of accounts', definitionVi: 'Kiểm toán', example: 'The company was audited.', order: 97 },
        { word: 'Accountant', phonetic: '/ə-ˈkau̇n-tənt/', definition: 'A person who keeps financial accounts', definitionVi: 'Kế toán', example: 'Consult your accountant.', order: 98 },
        { word: 'Accounting', phonetic: '/ə-ˈkau̇n-tiŋ/', definition: 'The process of recording financial transactions', definitionVi: 'Kế toán', example: 'She works in accounting.', order: 99 },
        { word: 'Bookkeeping', phonetic: '/ˈbu̇k-ˌkē-piŋ/', definition: 'The activity of recording financial transactions', definitionVi: 'Ghi sổ', example: 'Accurate bookkeeping is essential.', order: 100 },
      ],
      'TOEIC Technology & IT': [
        { word: 'Software', phonetic: '/ˈsȯf(t)-ˌwer/', definition: 'Programs and other operating information used by a computer', definitionVi: 'Phần mềm', example: 'Install the latest software update.', order: 1 },
        { word: 'Hardware', phonetic: '/ˈhärd-ˌwer/', definition: 'The physical components of a computer', definitionVi: 'Phần cứng', example: 'We need to upgrade the hardware.', order: 2 },
        { word: 'Database', phonetic: '/ˈdā-tə-ˌbās/', definition: 'A structured set of data held in a computer', definitionVi: 'Cơ sở dữ liệu', example: 'The database stores customer information.', order: 3 },
        { word: 'Network', phonetic: '/ˈnet-ˌwərk/', definition: 'A group of interconnected computers', definitionVi: 'Mạng lưới', example: 'Connect to the company network.', order: 4 },
        { word: 'Server', phonetic: '/ˈsər-vər/', definition: 'A computer that provides data to other computers', definitionVi: 'Máy chủ', example: 'The server is down for maintenance.', order: 5 },
        { word: 'Password', phonetic: '/ˈpas-ˌwərd/', definition: 'A secret word or phrase used to gain access', definitionVi: 'Mật khẩu', example: 'Change your password regularly.', order: 6 },
        { word: 'Download', phonetic: '/ˈdau̇n-ˌlōd/', definition: 'Copy data from one computer system to another', definitionVi: 'Tải xuống', example: 'Download the file from the website.', order: 7 },
        { word: 'Upload', phonetic: '/ˈəp-ˌlōd/', definition: 'Transfer data to a remote computer system', definitionVi: 'Tải lên', example: 'Upload your documents here.', order: 8 },
        { word: 'Browser', phonetic: '/ˈbrau̇-zər/', definition: 'A program used to view websites', definitionVi: 'Trình duyệt', example: 'Open the website in your browser.', order: 9 },
        { word: 'Application', phonetic: '/ˌa-plə-ˈkā-shən/', definition: 'A program designed for a specific purpose', definitionVi: 'Ứng dụng', example: 'Download the mobile application.', order: 10 },
        { word: 'Computer', phonetic: '/kəm-ˈpyü-tər/', definition: 'An electronic device for storing and processing data', definitionVi: 'Máy tính', example: 'The computer is slow today.', order: 11 },
        { word: 'Laptop', phonetic: '/ˈlap-ˌtäp/', definition: 'A portable computer', definitionVi: 'Máy tính xách tay', example: 'I use my laptop for work.', order: 12 },
        { word: 'Desktop', phonetic: '/ˈdesk-ˌtäp/', definition: 'A computer designed for use at a desk', definitionVi: 'Máy tính để bàn', example: 'The desktop computer is powerful.', order: 13 },
        { word: 'Tablet', phonetic: '/ˈta-blət/', definition: 'A portable computer with a touchscreen', definitionVi: 'Máy tính bảng', example: 'Use the tablet for presentations.', order: 14 },
        { word: 'Smartphone', phonetic: '/ˈsmärt-ˌfōn/', definition: 'A mobile phone with advanced features', definitionVi: 'Điện thoại thông minh', example: 'My smartphone has many apps.', order: 15 },
        { word: 'Device', phonetic: '/di-ˈvīs/', definition: 'A piece of equipment', definitionVi: 'Thiết bị', example: 'This device is compatible.', order: 16 },
        { word: 'Gadget', phonetic: '/ˈga-jət/', definition: 'A small mechanical device', definitionVi: 'Đồ dùng công nghệ', example: 'This is a useful gadget.', order: 17 },
        { word: 'System', phonetic: '/ˈsis-təm/', definition: 'A set of connected things', definitionVi: 'Hệ thống', example: 'The system is operational.', order: 18 },
        { word: 'Operating system', phonetic: '/ˈä-pə-ˌrā-tiŋ ˈsis-təm/', definition: 'Software that manages computer hardware', definitionVi: 'Hệ điều hành', example: 'Update your operating system.', order: 19 },
        { word: 'Windows', phonetic: '/ˈwin-ˌdōz/', definition: 'A Microsoft operating system', definitionVi: 'Windows', example: 'I use Windows 10.', order: 20 },
        { word: 'Mac', phonetic: '/ˈmak/', definition: 'A Macintosh computer', definitionVi: 'Mac', example: 'The Mac is reliable.', order: 21 },
        { word: 'Linux', phonetic: '/ˈli-nəks/', definition: 'An open-source operating system', definitionVi: 'Linux', example: 'Linux is free to use.', order: 22 },
        { word: 'Program', phonetic: '/ˈprō-ˌgram/', definition: 'A set of instructions for a computer', definitionVi: 'Chương trình', example: 'Install the program.', order: 23 },
        { word: 'Code', phonetic: '/ˈkōd/', definition: 'Instructions written in a programming language', definitionVi: 'Mã', example: 'Write clean code.', order: 24 },
        { word: 'Programming', phonetic: '/ˈprō-ˌgra-miŋ/', definition: 'The process of writing computer programs', definitionVi: 'Lập trình', example: 'She works in programming.', order: 25 },
        { word: 'Developer', phonetic: '/di-ˈve-lə-pər/', definition: 'A person who writes computer programs', definitionVi: 'Lập trình viên', example: 'The developer fixed the bug.', order: 26 },
        { word: 'Programmer', phonetic: '/ˈprō-ˌgra-mər/', definition: 'A person who writes computer programs', definitionVi: 'Lập trình viên', example: 'We need a programmer.', order: 27 },
        { word: 'Engineer', phonetic: '/ˌen-jə-ˈnir/', definition: 'A person who designs and builds systems', definitionVi: 'Kỹ sư', example: 'The engineer solved the problem.', order: 28 },
        { word: 'IT', phonetic: '/ˌī-ˈtē/', definition: 'Information Technology', definitionVi: 'Công nghệ thông tin', example: 'He works in IT.', order: 29 },
        { word: 'Technology', phonetic: '/tek-ˈnä-lə-jē/', definition: 'The application of scientific knowledge', definitionVi: 'Công nghệ', example: 'Technology is advancing rapidly.', order: 30 },
        { word: 'Digital', phonetic: '/ˈdi-jə-təl/', definition: 'Relating to computers or the internet', definitionVi: 'Kỹ thuật số', example: 'We live in a digital age.', order: 31 },
        { word: 'Electronic', phonetic: '/i-ˌlek-ˈträ-nik/', definition: 'Relating to devices using electricity', definitionVi: 'Điện tử', example: 'Electronic devices are everywhere.', order: 32 },
        { word: 'Internet', phonetic: '/ˈin-tər-ˌnet/', definition: 'A global network of computers', definitionVi: 'Internet', example: 'Connect to the internet.', order: 33 },
        { word: 'Website', phonetic: '/ˈweb-ˌsīt/', definition: 'A location on the internet', definitionVi: 'Trang web', example: 'Visit our website.', order: 34 },
        { word: 'Web page', phonetic: '/ˈweb ˈpāj/', definition: 'A single page on a website', definitionVi: 'Trang web', example: 'Open the web page.', order: 35 },
        { word: 'URL', phonetic: '/ˌyü-ˌär-ˈel/', definition: 'Uniform Resource Locator', definitionVi: 'Địa chỉ web', example: 'Enter the URL here.', order: 36 },
        { word: 'Link', phonetic: '/ˈliŋk/', definition: 'A connection between web pages', definitionVi: 'Liên kết', example: 'Click the link.', order: 37 },
        { word: 'Click', phonetic: '/ˈklik/', definition: 'Press a button on a mouse', definitionVi: 'Nhấp chuột', example: 'Click here to continue.', order: 38 },
        { word: 'Mouse', phonetic: '/ˈmau̇s/', definition: 'A pointing device for computers', definitionVi: 'Chuột', example: 'Use the mouse to navigate.', order: 39 },
        { word: 'Keyboard', phonetic: '/ˈkē-ˌbȯrd/', definition: 'A set of keys for typing', definitionVi: 'Bàn phím', example: 'Type on the keyboard.', order: 40 },
        { word: 'Monitor', phonetic: '/ˈmä-nə-tər/', definition: 'A screen for displaying information', definitionVi: 'Màn hình', example: 'The monitor is large.', order: 41 },
        { word: 'Screen', phonetic: '/ˈskrēn/', definition: 'A display surface', definitionVi: 'Màn hình', example: 'The screen is bright.', order: 42 },
        { word: 'Display', phonetic: '/di-ˈsplā/', definition: 'A device for showing information', definitionVi: 'Màn hình', example: 'The display is clear.', order: 43 },
        { word: 'Resolution', phonetic: '/ˌrez-ə-ˈlü-shən/', definition: 'The number of pixels on a screen', definitionVi: 'Độ phân giải', example: 'The resolution is high.', order: 44 },
        { word: 'Pixel', phonetic: '/ˈpik-səl/', definition: 'The smallest unit of a digital image', definitionVi: 'Điểm ảnh', example: 'The image has many pixels.', order: 45 },
        { word: 'Memory', phonetic: '/ˈme-mə-rē/', definition: 'Computer storage for data', definitionVi: 'Bộ nhớ', example: 'The computer has 8GB of memory.', order: 46 },
        { word: 'RAM', phonetic: '/ˈram/', definition: 'Random Access Memory', definitionVi: 'RAM', example: 'Upgrade the RAM.', order: 47 },
        { word: 'Storage', phonetic: '/ˈstȯr-ij/', definition: 'Space for storing data', definitionVi: 'Lưu trữ', example: 'We need more storage.', order: 48 },
        { word: 'Hard drive', phonetic: '/ˈhärd ˈdrīv/', definition: 'A device for storing data', definitionVi: 'Ổ cứng', example: 'The hard drive is full.', order: 49 },
        { word: 'SSD', phonetic: '/ˌes-ˌes-ˈdē/', definition: 'Solid State Drive', definitionVi: 'Ổ cứng SSD', example: 'SSD is faster than HDD.', order: 50 },
        { word: 'USB', phonetic: '/ˌyü-ˌes-ˈbē/', definition: 'Universal Serial Bus', definitionVi: 'USB', example: 'Plug in the USB drive.', order: 51 },
        { word: 'Flash drive', phonetic: '/ˈflash ˈdrīv/', definition: 'A portable storage device', definitionVi: 'USB', example: 'Save files to the flash drive.', order: 52 },
        { word: 'CD', phonetic: '/ˌsē-ˈdē/', definition: 'Compact Disc', definitionVi: 'Đĩa CD', example: 'Insert the CD.', order: 53 },
        { word: 'DVD', phonetic: '/ˌdē-ˌvē-ˈdē/', definition: 'Digital Versatile Disc', definitionVi: 'Đĩa DVD', example: 'Play the DVD.', order: 54 },
        { word: 'Blu-ray', phonetic: '/ˈblü-ˈrā/', definition: 'A high-definition optical disc', definitionVi: 'Blu-ray', example: 'Watch the Blu-ray movie.', order: 55 },
        { word: 'Wi-Fi', phonetic: '/ˈwī-ˌfī/', definition: 'Wireless networking technology', definitionVi: 'Wi-Fi', example: 'Connect to Wi-Fi.', order: 56 },
        { word: 'Wireless', phonetic: '/ˈwīr-ləs/', definition: 'Using radio waves instead of wires', definitionVi: 'Không dây', example: 'Use wireless connection.', order: 57 },
        { word: 'Bluetooth', phonetic: '/ˈblü-ˌtüth/', definition: 'A wireless technology standard', definitionVi: 'Bluetooth', example: 'Pair devices via Bluetooth.', order: 58 },
        { word: 'Connection', phonetic: '/kə-ˈnek-shən/', definition: 'A link between devices', definitionVi: 'Kết nối', example: 'Check your internet connection.', order: 59 },
        { word: 'Connect', phonetic: '/kə-ˈnekt/', definition: 'Join or link together', definitionVi: 'Kết nối', example: 'Connect to the network.', order: 60 },
        { word: 'Disconnect', phonetic: '/ˌdis-kə-ˈnekt/', definition: 'Break the connection', definitionVi: 'Ngắt kết nối', example: 'Disconnect from the network.', order: 61 },
        { word: 'Online', phonetic: '/ˈän-ˌlīn/', definition: 'Connected to the internet', definitionVi: 'Trực tuyến', example: 'Shop online.', order: 62 },
        { word: 'Offline', phonetic: '/ˈȯf-ˌlīn/', definition: 'Not connected to the internet', definitionVi: 'Ngoại tuyến', example: 'Work offline.', order: 63 },
        { word: 'Email', phonetic: '/ˈē-ˌmāl/', definition: 'Messages distributed by electronic means', definitionVi: 'Email', example: 'Check your email.', order: 64 },
        { word: 'Inbox', phonetic: '/ˈin-ˌbäks/', definition: 'A folder for received emails', definitionVi: 'Hộp thư đến', example: 'Check your inbox.', order: 65 },
        { word: 'Outbox', phonetic: '/ˈau̇t-ˌbäks/', definition: 'A folder for sent emails', definitionVi: 'Hộp thư đi', example: 'The email is in the outbox.', order: 66 },
        { word: 'Spam', phonetic: '/ˈspam/', definition: 'Unsolicited email messages', definitionVi: 'Thư rác', example: 'Delete spam emails.', order: 67 },
        { word: 'Virus', phonetic: '/ˈvī-rəs/', definition: 'Malicious software', definitionVi: 'Virus', example: 'Scan for viruses.', order: 68 },
        { word: 'Malware', phonetic: '/ˈmal-ˌwer/', definition: 'Malicious software', definitionVi: 'Phần mềm độc hại', example: 'Protect against malware.', order: 69 },
        { word: 'Antivirus', phonetic: '/ˈan-tē-ˌvī-rəs/', definition: 'Software that protects against viruses', definitionVi: 'Phần mềm diệt virus', example: 'Install antivirus software.', order: 70 },
        { word: 'Firewall', phonetic: '/ˈfīr-ˌwȯl/', definition: 'A security system for networks', definitionVi: 'Tường lửa', example: 'Configure the firewall.', order: 71 },
        { word: 'Security', phonetic: '/si-ˈkyu̇r-ə-tē/', definition: 'Protection against threats', definitionVi: 'Bảo mật', example: 'Improve security measures.', order: 72 },
        { word: 'Encryption', phonetic: '/in-ˈkrip-shən/', definition: 'The process of encoding data', definitionVi: 'Mã hóa', example: 'Use encryption for security.', order: 73 },
        { word: 'Backup', phonetic: '/ˈbak-ˌəp/', definition: 'A copy of data for protection', definitionVi: 'Sao lưu', example: 'Create a backup.', order: 74 },
        { word: 'Restore', phonetic: '/ri-ˈstȯr/', definition: 'Return data from a backup', definitionVi: 'Khôi phục', example: 'Restore from backup.', order: 75 },
        { word: 'Save', phonetic: '/ˈsāv/', definition: 'Store data in a file', definitionVi: 'Lưu', example: 'Save your work frequently.', order: 76 },
        { word: 'File', phonetic: '/ˈfīl/', definition: 'A collection of data', definitionVi: 'Tệp tin', example: 'Open the file.', order: 77 },
        { word: 'Folder', phonetic: '/ˈfōl-dər/', definition: 'A container for organizing files', definitionVi: 'Thư mục', example: 'Create a new folder.', order: 78 },
        { word: 'Directory', phonetic: '/də-ˈrek-t(ə-)rē/', definition: 'A folder containing files', definitionVi: 'Thư mục', example: 'Navigate to the directory.', order: 79 },
        { word: 'Path', phonetic: '/ˈpath/', definition: 'The location of a file', definitionVi: 'Đường dẫn', example: 'Check the file path.', order: 80 },
        { word: 'Copy', phonetic: '/ˈkä-pē/', definition: 'Duplicate data', definitionVi: 'Sao chép', example: 'Copy the file.', order: 81 },
        { word: 'Paste', phonetic: '/ˈpāst/', definition: 'Insert copied data', definitionVi: 'Dán', example: 'Paste the text here.', order: 82 },
        { word: 'Cut', phonetic: '/ˈkət/', definition: 'Remove data for moving', definitionVi: 'Cắt', example: 'Cut and paste the text.', order: 83 },
        { word: 'Delete', phonetic: '/di-ˈlēt/', definition: 'Remove data permanently', definitionVi: 'Xóa', example: 'Delete the file.', order: 84 },
        { word: 'Undo', phonetic: '/ˌən-ˈdü/', definition: 'Reverse the last action', definitionVi: 'Hoàn tác', example: 'Press undo to reverse.', order: 85 },
        { word: 'Redo', phonetic: '/ˌrē-ˈdü/', definition: 'Repeat the last undone action', definitionVi: 'Làm lại', example: 'Press redo to repeat.', order: 86 },
        { word: 'Search', phonetic: '/ˈsərch/', definition: 'Look for information', definitionVi: 'Tìm kiếm', example: 'Search for files.', order: 87 },
        { word: 'Find', phonetic: '/ˈfīnd/', definition: 'Locate something', definitionVi: 'Tìm', example: 'Find the document.', order: 88 },
        { word: 'Replace', phonetic: '/ri-ˈplās/', definition: 'Substitute one thing for another', definitionVi: 'Thay thế', example: 'Replace the text.', order: 89 },
        { word: 'Edit', phonetic: '/ˈe-dət/', definition: 'Modify content', definitionVi: 'Chỉnh sửa', example: 'Edit the document.', order: 90 },
        { word: 'Format', phonetic: '/ˈfȯr-ˌmat/', definition: 'The way data is arranged', definitionVi: 'Định dạng', example: 'Change the format.', order: 91 },
        { word: 'Font', phonetic: '/ˈfänt/', definition: 'A style of text', definitionVi: 'Phông chữ', example: 'Change the font size.', order: 92 },
        { word: 'Print', phonetic: '/ˈprint/', definition: 'Produce a hard copy', definitionVi: 'In', example: 'Print the document.', order: 93 },
        { word: 'Printer', phonetic: '/ˈprin-tər/', definition: 'A machine for printing', definitionVi: 'Máy in', example: 'The printer is out of paper.', order: 94 },
        { word: 'Scanner', phonetic: '/ˈska-nər/', definition: 'A device that converts documents to digital format', definitionVi: 'Máy quét', example: 'Scan the document.', order: 95 },
        { word: 'Update', phonetic: '/ˌəp-ˈdāt/', definition: 'Make something more current', definitionVi: 'Cập nhật', example: 'Update the software.', order: 96 },
        { word: 'Upgrade', phonetic: '/ˌəp-ˈgrād/', definition: 'Improve to a better version', definitionVi: 'Nâng cấp', example: 'Upgrade your system.', order: 97 },
        { word: 'Install', phonetic: '/in-ˈstȯl/', definition: 'Set up software or hardware', definitionVi: 'Cài đặt', example: 'Install the program.', order: 98 },
        { word: 'Uninstall', phonetic: '/ˌən-in-ˈstȯl/', definition: 'Remove software from a computer', definitionVi: 'Gỡ cài đặt', example: 'Uninstall the application.', order: 99 },
        { word: 'Bug', phonetic: '/ˈbəg/', definition: 'An error in software', definitionVi: 'Lỗi', example: 'Fix the bug.', order: 100 },
      ],
      'TOEIC Health & Medical': [
        { word: 'Symptom', phonetic: '/ˈsim(p)-təm/', definition: 'A physical or mental feature indicating a condition', definitionVi: 'Triệu chứng', example: 'Fever is a common symptom of flu.', order: 1 },
        { word: 'Diagnosis', phonetic: '/ˌdī-ig-ˈnō-səs/', definition: 'The identification of a disease', definitionVi: 'Chẩn đoán', example: 'The doctor made a diagnosis.', order: 2 },
        { word: 'Prescription', phonetic: '/pri-ˈskrip-shən/', definition: 'An instruction written by a medical practitioner', definitionVi: 'Đơn thuốc', example: 'Get your prescription filled at the pharmacy.', order: 3 },
        { word: 'Treatment', phonetic: '/ˈtrēt-mənt/', definition: 'Medical care given to a patient', definitionVi: 'Điều trị', example: 'The treatment was successful.', order: 4 },
        { word: 'Surgery', phonetic: '/ˈsər-jə-rē/', definition: 'Medical treatment involving operations', definitionVi: 'Phẫu thuật', example: 'He needs surgery next month.', order: 5 },
        { word: 'Patient', phonetic: '/ˈpā-shənt/', definition: 'A person receiving medical treatment', definitionVi: 'Bệnh nhân', example: 'The patient is recovering well.', order: 6 },
        { word: 'Physician', phonetic: '/fə-ˈzi-shən/', definition: 'A medical doctor', definitionVi: 'Bác sĩ', example: 'Consult your physician for advice.', order: 7 },
        { word: 'Pharmacy', phonetic: '/ˈfär-mə-sē/', definition: 'A place where medicines are dispensed', definitionVi: 'Hiệu thuốc', example: 'Buy medicine at the pharmacy.', order: 8 },
        { word: 'Appointment', phonetic: '/ə-ˈpȯint-mənt/', definition: 'An arrangement to meet a doctor', definitionVi: 'Cuộc hẹn với bác sĩ', example: 'Schedule a doctor\'s appointment.', order: 9 },
        { word: 'Insurance', phonetic: '/in-ˈshu̇r-ən(t)s/', definition: 'Coverage for medical expenses', definitionVi: 'Bảo hiểm', example: 'Does your insurance cover this?', order: 10 },
        { word: 'Doctor', phonetic: '/ˈdäk-tər/', definition: 'A qualified medical practitioner', definitionVi: 'Bác sĩ', example: 'See a doctor if symptoms persist.', order: 11 },
        { word: 'Nurse', phonetic: '/ˈnərs/', definition: 'A person trained to care for the sick', definitionVi: 'Y tá', example: 'The nurse checked my vital signs.', order: 12 },
        { word: 'Hospital', phonetic: '/ˈhä-spi-təl/', definition: 'An institution providing medical treatment', definitionVi: 'Bệnh viện', example: 'He was admitted to the hospital.', order: 13 },
        { word: 'Clinic', phonetic: '/ˈkli-nik/', definition: 'A place for medical treatment', definitionVi: 'Phòng khám', example: 'Visit the clinic for a checkup.', order: 14 },
        { word: 'Emergency', phonetic: '/i-ˈmər-jən(t)-sē/', definition: 'A serious situation requiring immediate action', definitionVi: 'Cấp cứu', example: 'Call 911 for emergencies.', order: 15 },
        { word: 'Ambulance', phonetic: '/ˈam-byə-lən(t)s/', definition: 'A vehicle for transporting patients', definitionVi: 'Xe cứu thương', example: 'Call an ambulance immediately.', order: 16 },
        { word: 'Medicine', phonetic: '/ˈme-də-sən/', definition: 'A substance used to treat illness', definitionVi: 'Thuốc', example: 'Take the medicine as prescribed.', order: 17 },
        { word: 'Medication', phonetic: '/ˌme-də-ˈkā-shən/', definition: 'A drug or medicine', definitionVi: 'Thuốc', example: 'Take your medication regularly.', order: 18 },
        { word: 'Drug', phonetic: '/ˈdrəg/', definition: 'A medicine or substance', definitionVi: 'Thuốc', example: 'The drug is effective.', order: 19 },
        { word: 'Pill', phonetic: '/ˈpil/', definition: 'A small round mass of medicine', definitionVi: 'Viên thuốc', example: 'Take one pill twice daily.', order: 20 },
        { word: 'Tablet', phonetic: '/ˈta-blət/', definition: 'A compressed medicine', definitionVi: 'Viên nén', example: 'Swallow the tablet with water.', order: 21 },
        { word: 'Capsule', phonetic: '/ˈkap-səl/', definition: 'A small container of medicine', definitionVi: 'Viên nang', example: 'Take the capsule after meals.', order: 22 },
        { word: 'Dose', phonetic: '/ˈdōs/', definition: 'A quantity of medicine', definitionVi: 'Liều lượng', example: 'Take the correct dose.', order: 23 },
        { word: 'Dosage', phonetic: '/ˈdō-sij/', definition: 'The size or frequency of a dose', definitionVi: 'Liều dùng', example: 'Check the dosage instructions.', order: 24 },
        { word: 'Side effect', phonetic: '/ˈsīd i-ˈfekt/', definition: 'An unwanted effect of a drug', definitionVi: 'Tác dụng phụ', example: 'Report any side effects.', order: 25 },
        { word: 'Allergy', phonetic: '/ˈa-lər-jē/', definition: 'A reaction to a substance', definitionVi: 'Dị ứng', example: 'I have a peanut allergy.', order: 26 },
        { word: 'Allergic', phonetic: '/ə-ˈlər-jik/', definition: 'Having an allergy', definitionVi: 'Dị ứng', example: 'I\'m allergic to pollen.', order: 27 },
        { word: 'Pain', phonetic: '/ˈpān/', definition: 'Physical suffering', definitionVi: 'Đau', example: 'I have pain in my back.', order: 28 },
        { word: 'Ache', phonetic: '/ˈāk/', definition: 'A continuous pain', definitionVi: 'Đau nhức', example: 'I have a headache.', order: 29 },
        { word: 'Headache', phonetic: '/ˈhed-ˌāk/', definition: 'A pain in the head', definitionVi: 'Đau đầu', example: 'I have a severe headache.', order: 30 },
        { word: 'Fever', phonetic: '/ˈfē-vər/', definition: 'An abnormally high body temperature', definitionVi: 'Sốt', example: 'She has a high fever.', order: 31 },
        { word: 'Temperature', phonetic: '/ˈtem-pər-ə-ˌchu̇r/', definition: 'The degree of heat in the body', definitionVi: 'Nhiệt độ', example: 'Check your temperature.', order: 32 },
        { word: 'Cough', phonetic: '/ˈkäf/', definition: 'A sudden expulsion of air from the lungs', definitionVi: 'Ho', example: 'I have a persistent cough.', order: 33 },
        { word: 'Sneeze', phonetic: '/ˈsnēz/', definition: 'A sudden expulsion of air through the nose', definitionVi: 'Hắt hơi', example: 'Cover your mouth when you sneeze.', order: 34 },
        { word: 'Cold', phonetic: '/ˈkōld/', definition: 'A common viral infection', definitionVi: 'Cảm lạnh', example: 'I caught a cold.', order: 35 },
        { word: 'Flu', phonetic: '/ˈflü/', definition: 'Influenza, a viral infection', definitionVi: 'Cúm', example: 'I have the flu.', order: 36 },
        { word: 'Infection', phonetic: '/in-ˈfek-shən/', definition: 'The invasion of the body by harmful organisms', definitionVi: 'Nhiễm trùng', example: 'The infection is spreading.', order: 37 },
        { word: 'Disease', phonetic: '/di-ˈzēz/', definition: 'A disorder of structure or function', definitionVi: 'Bệnh', example: 'The disease is treatable.', order: 38 },
        { word: 'Illness', phonetic: '/ˈil-nəs/', definition: 'A disease or period of sickness', definitionVi: 'Bệnh tật', example: 'She recovered from her illness.', order: 39 },
        { word: 'Sickness', phonetic: '/ˈsik-nəs/', definition: 'The state of being ill', definitionVi: 'Ốm đau', example: 'Report any sickness.', order: 40 },
        { word: 'Injury', phonetic: '/ˈin-jə-rē/', definition: 'Harm or damage', definitionVi: 'Chấn thương', example: 'He suffered a serious injury.', order: 41 },
        { word: 'Wound', phonetic: '/ˈwünd/', definition: 'An injury to living tissue', definitionVi: 'Vết thương', example: 'Clean the wound carefully.', order: 42 },
        { word: 'Bruise', phonetic: '/ˈbrüz/', definition: 'A discoloration of the skin', definitionVi: 'Vết bầm', example: 'I have a bruise on my arm.', order: 43 },
        { word: 'Cut', phonetic: '/ˈkət/', definition: 'An opening made with a sharp tool', definitionVi: 'Vết cắt', example: 'The cut is deep.', order: 44 },
        { word: 'Bleeding', phonetic: '/ˈblē-diŋ/', definition: 'The escape of blood', definitionVi: 'Chảy máu', example: 'Stop the bleeding.', order: 45 },
        { word: 'Bandage', phonetic: '/ˈban-dij/', definition: 'A strip of material for covering wounds', definitionVi: 'Băng', example: 'Apply a bandage to the wound.', order: 46 },
        { word: 'Band-aid', phonetic: '/ˈband-ˌād/', definition: 'An adhesive bandage', definitionVi: 'Băng dán', example: 'Put a band-aid on the cut.', order: 47 },
        { word: 'X-ray', phonetic: '/ˈeks-ˌrā/', definition: 'A form of electromagnetic radiation', definitionVi: 'X-quang', example: 'The doctor ordered an X-ray.', order: 48 },
        { word: 'Scan', phonetic: '/ˈskan/', definition: 'An examination using imaging technology', definitionVi: 'Quét', example: 'Get a CT scan.', order: 49 },
        { word: 'Test', phonetic: '/ˈtest/', definition: 'A medical examination', definitionVi: 'Xét nghiệm', example: 'Take a blood test.', order: 50 },
        { word: 'Blood test', phonetic: '/ˈbləd ˈtest/', definition: 'An analysis of a blood sample', definitionVi: 'Xét nghiệm máu', example: 'The blood test results are normal.', order: 51 },
        { word: 'Lab', phonetic: '/ˈlab/', definition: 'A laboratory', definitionVi: 'Phòng thí nghiệm', example: 'Send samples to the lab.', order: 52 },
        { word: 'Laboratory', phonetic: '/ˈla-b(ə-)rə-ˌtȯr-ē/', definition: 'A room for scientific experiments', definitionVi: 'Phòng thí nghiệm', example: 'The laboratory is well-equipped.', order: 53 },
        { word: 'Result', phonetic: '/ri-ˈzəlt/', definition: 'The outcome of a test', definitionVi: 'Kết quả', example: 'The test results are positive.', order: 54 },
        { word: 'Report', phonetic: '/ri-ˈpȯrt/', definition: 'A detailed account', definitionVi: 'Báo cáo', example: 'Review the medical report.', order: 55 },
        { word: 'Medical record', phonetic: '/ˈme-di-kəl ˈre-kərd/', definition: 'A document of medical history', definitionVi: 'Hồ sơ y tế', example: 'Access your medical records.', order: 56 },
        { word: 'Chart', phonetic: '/ˈchärt/', definition: 'A medical record', definitionVi: 'Biểu đồ', example: 'Check the patient\'s chart.', order: 57 },
        { word: 'History', phonetic: '/ˈhis-t(ə-)rē/', definition: 'A record of past events', definitionVi: 'Lịch sử', example: 'Review your medical history.', order: 58 },
        { word: 'Medical history', phonetic: '/ˈme-di-kəl ˈhis-t(ə-)rē/', definition: 'A record of past medical conditions', definitionVi: 'Tiền sử bệnh', example: 'Provide your medical history.', order: 59 },
        { word: 'Condition', phonetic: '/kən-ˈdi-shən/', definition: 'A state of health', definitionVi: 'Tình trạng', example: 'The patient\'s condition is stable.', order: 60 },
        { word: 'Disorder', phonetic: '/dis-ˈȯr-dər/', definition: 'A disruption of normal function', definitionVi: 'Rối loạn', example: 'He has a sleep disorder.', order: 61 },
        { word: 'Syndrome', phonetic: '/ˈsin-ˌdrōm/', definition: 'A group of symptoms', definitionVi: 'Hội chứng', example: 'She has carpal tunnel syndrome.', order: 62 },
        { word: 'Chronic', phonetic: '/ˈkrä-nik/', definition: 'Persisting for a long time', definitionVi: 'Mãn tính', example: 'He has a chronic condition.', order: 63 },
        { word: 'Acute', phonetic: '/ə-ˈkyüt/', definition: 'Severe but of short duration', definitionVi: 'Cấp tính', example: 'This is an acute illness.', order: 64 },
        { word: 'Severe', phonetic: '/sə-ˈvir/', definition: 'Very serious', definitionVi: 'Nghiêm trọng', example: 'The symptoms are severe.', order: 65 },
        { word: 'Mild', phonetic: '/ˈmīld/', definition: 'Not severe', definitionVi: 'Nhẹ', example: 'The symptoms are mild.', order: 66 },
        { word: 'Recovery', phonetic: '/ri-ˈkə-və-rē/', definition: 'The process of returning to health', definitionVi: 'Hồi phục', example: 'She is making a good recovery.', order: 67 },
        { word: 'Recover', phonetic: '/ri-ˈkə-vər/', definition: 'Return to a normal state', definitionVi: 'Hồi phục', example: 'He is recovering well.', order: 68 },
        { word: 'Heal', phonetic: '/ˈhēl/', definition: 'Become sound or healthy again', definitionVi: 'Lành', example: 'The wound will heal soon.', order: 69 },
        { word: 'Cure', phonetic: '/ˈkyu̇r/', definition: 'Relieve from a disease', definitionVi: 'Chữa khỏi', example: 'There is no cure yet.', order: 70 },
        { word: 'Therapy', phonetic: '/ˈther-ə-pē/', definition: 'Treatment intended to relieve', definitionVi: 'Liệu pháp', example: 'She is undergoing therapy.', order: 71 },
        { word: 'Physical therapy', phonetic: '/ˈfi-zi-kəl ˈther-ə-pē/', definition: 'Treatment using physical methods', definitionVi: 'Vật lý trị liệu', example: 'He needs physical therapy.', order: 72 },
        { word: 'Rehabilitation', phonetic: '/ˌrē-ə-ˌbil-ə-ˈtā-shən/', definition: 'The process of restoring health', definitionVi: 'Phục hồi chức năng', example: 'The rehabilitation is going well.', order: 73 },
        { word: 'Exercise', phonetic: '/ˈek-sər-ˌsīz/', definition: 'Physical activity for health', definitionVi: 'Tập thể dục', example: 'Exercise regularly for good health.', order: 74 },
        { word: 'Fitness', phonetic: '/ˈfit-nəs/', definition: 'The condition of being physically fit', definitionVi: 'Thể lực', example: 'Maintain your fitness.', order: 75 },
        { word: 'Health', phonetic: '/ˈhelth/', definition: 'The state of being free from illness', definitionVi: 'Sức khỏe', example: 'Good health is important.', order: 76 },
        { word: 'Wellness', phonetic: '/ˈwel-nəs/', definition: 'The state of being in good health', definitionVi: 'Sức khỏe', example: 'Focus on wellness.', order: 77 },
        { word: 'Prevention', phonetic: '/pri-ˈven(t)-shən/', definition: 'The action of preventing something', definitionVi: 'Phòng ngừa', example: 'Prevention is better than cure.', order: 78 },
        { word: 'Prevent', phonetic: '/pri-ˈvent/', definition: 'Stop something from happening', definitionVi: 'Ngăn ngừa', example: 'Prevent the spread of disease.', order: 79 },
        { word: 'Vaccine', phonetic: '/vak-ˈsēn/', definition: 'A substance used to stimulate immunity', definitionVi: 'Vắc-xin', example: 'Get vaccinated against flu.', order: 80 },
        { word: 'Vaccination', phonetic: '/ˌvak-sə-ˈnā-shən/', definition: 'The action of vaccinating', definitionVi: 'Tiêm chủng', example: 'Schedule your vaccination.', order: 81 },
        { word: 'Immunization', phonetic: '/ˌim-yə-nə-ˈzā-shən/', definition: 'The process of making immune', definitionVi: 'Miễn dịch', example: 'Complete your immunization.', order: 82 },
        { word: 'Checkup', phonetic: '/ˈche-ˌkəp/', definition: 'A routine medical examination', definitionVi: 'Khám sức khỏe', example: 'Schedule an annual checkup.', order: 83 },
        { word: 'Examination', phonetic: '/ig-ˌzam-ə-ˈnā-shən/', definition: 'A detailed inspection', definitionVi: 'Khám', example: 'The examination revealed nothing.', order: 84 },
        { word: 'Physical', phonetic: '/ˈfi-zi-kəl/', definition: 'A medical examination', definitionVi: 'Khám sức khỏe', example: 'Get a physical exam.', order: 85 },
        { word: 'Vital signs', phonetic: '/ˈvī-təl ˈsīnz/', definition: 'Measurements of basic body functions', definitionVi: 'Dấu hiệu sinh tồn', example: 'Check the patient\'s vital signs.', order: 86 },
        { word: 'Pulse', phonetic: '/ˈpəls/', definition: 'The rhythm of the heartbeat', definitionVi: 'Mạch', example: 'Check your pulse rate.', order: 87 },
        { word: 'Blood pressure', phonetic: '/ˈbləd ˈpre-shər/', definition: 'The pressure of blood in the arteries', definitionVi: 'Huyết áp', example: 'Monitor your blood pressure.', order: 88 },
        { word: 'Heart rate', phonetic: '/ˈhärt ˈrāt/', definition: 'The number of heartbeats per minute', definitionVi: 'Nhịp tim', example: 'Your heart rate is normal.', order: 89 },
        { word: 'Breathing', phonetic: '/ˈbrē-thiŋ/', definition: 'The process of taking in air', definitionVi: 'Hô hấp', example: 'Check your breathing.', order: 90 },
        { word: 'Respiration', phonetic: '/ˌres-pə-ˈrā-shən/', definition: 'The action of breathing', definitionVi: 'Hô hấp', example: 'Monitor respiration rate.', order: 91 },
        { word: 'Oxygen', phonetic: '/ˈäk-si-jən/', definition: 'A gas essential for life', definitionVi: 'Ôxy', example: 'The patient needs oxygen.', order: 92 },
        { word: 'Anesthesia', phonetic: '/ˌa-nəs-ˈthē-zhə/', definition: 'Insensitivity to pain', definitionVi: 'Gây mê', example: 'General anesthesia is required.', order: 93 },
        { word: 'Anesthetic', phonetic: '/ˌa-nəs-ˈthe-tik/', definition: 'A substance that causes anesthesia', definitionVi: 'Thuốc gây mê', example: 'Administer the anesthetic.', order: 94 },
        { word: 'Operation', phonetic: '/ˌä-pə-ˈrā-shən/', definition: 'A surgical procedure', definitionVi: 'Phẫu thuật', example: 'The operation was successful.', order: 95 },
        { word: 'Procedure', phonetic: '/prə-ˈsē-jər/', definition: 'A series of actions', definitionVi: 'Thủ tục', example: 'Follow the medical procedure.', order: 96 },
        { word: 'Anesthesia', phonetic: '/ˌa-nəs-ˈthē-zhə/', definition: 'Insensitivity to pain', definitionVi: 'Gây mê', example: 'General anesthesia is required.', order: 97 },
        { word: 'Stitch', phonetic: '/ˈstich/', definition: 'A loop of thread used to close a wound', definitionVi: 'Mũi khâu', example: 'The doctor removed the stitches.', order: 98 },
        { word: 'Suture', phonetic: '/ˈsü-chər/', definition: 'A stitch used to close a wound', definitionVi: 'Khâu', example: 'Remove the sutures in a week.', order: 99 },
        { word: 'Recovery room', phonetic: '/ri-ˈkə-və-rē ˈrüm/', definition: 'A room for post-operative care', definitionVi: 'Phòng hồi sức', example: 'The patient is in the recovery room.', order: 100 },
      ],
      'TOEIC Shopping & Retail': [
        { word: 'Purchase', phonetic: '/ˈpər-chəs/', definition: 'The action of buying something', definitionVi: 'Mua hàng', example: 'Make a purchase online.', order: 1 },
        { word: 'Receipt', phonetic: '/ri-ˈsēt/', definition: 'A document acknowledging payment', definitionVi: 'Hóa đơn', example: 'Keep your receipt for returns.', order: 2 },
        { word: 'Discount', phonetic: '/ˈdis-ˌkau̇nt/', definition: 'A deduction from the usual cost', definitionVi: 'Giảm giá', example: 'Get 20% discount today.', order: 3 },
        { word: 'Refund', phonetic: '/ˈrē-ˌfənd/', definition: 'Money returned to a purchaser', definitionVi: 'Hoàn tiền', example: 'Request a refund within 30 days.', order: 4 },
        { word: 'Exchange', phonetic: '/iks-ˈchānj/', definition: 'Give something and receive something else', definitionVi: 'Đổi hàng', example: 'Exchange the item for a different size.', order: 5 },
        { word: 'Warranty', phonetic: '/ˈwȯr-ən-tē/', definition: 'A written guarantee', definitionVi: 'Bảo hành', example: 'The product comes with a one-year warranty.', order: 6 },
        { word: 'Customer', phonetic: '/ˈkəs-tə-mər/', definition: 'A person who buys goods or services', definitionVi: 'Khách hàng', example: 'The customer was satisfied.', order: 7 },
        { word: 'Merchandise', phonetic: '/ˈmər-chən-ˌdīz/', definition: 'Goods for sale', definitionVi: 'Hàng hóa', example: 'The merchandise is on display.', order: 8 },
        { word: 'Inventory', phonetic: '/ˈin-vən-ˌtȯr-ē/', definition: 'A complete list of items in stock', definitionVi: 'Hàng tồn kho', example: 'Check the inventory before ordering.', order: 9 },
        { word: 'Supplier', phonetic: '/sə-ˈplī-ər/', definition: 'A person or organization that provides goods', definitionVi: 'Nhà cung cấp', example: 'Contact the supplier for more information.', order: 10 },
        { word: 'Shop', phonetic: '/ˈshäp/', definition: 'A place where goods are sold', definitionVi: 'Cửa hàng', example: 'Visit the shop downtown.', order: 11 },
        { word: 'Store', phonetic: '/ˈstȯr/', definition: 'A retail establishment', definitionVi: 'Cửa hàng', example: 'The store is open until 9 PM.', order: 12 },
        { word: 'Retailer', phonetic: '/ˈrē-ˌtā-lər/', definition: 'A person or business that sells goods', definitionVi: 'Nhà bán lẻ', example: 'The retailer offers good prices.', order: 13 },
        { word: 'Retail', phonetic: '/ˈrē-ˌtāl/', definition: 'The sale of goods to the public', definitionVi: 'Bán lẻ', example: 'The retail price is higher.', order: 14 },
        { word: 'Wholesale', phonetic: '/ˈhōl-ˌsāl/', definition: 'The selling of goods in large quantities', definitionVi: 'Bán buôn', example: 'We buy at wholesale prices.', order: 15 },
        { word: 'Wholesaler', phonetic: '/ˈhōl-ˌsā-lər/', definition: 'A person or company that sells in bulk', definitionVi: 'Nhà bán buôn', example: 'Contact the wholesaler.', order: 16 },
        { word: 'Vendor', phonetic: '/ˈven-dər/', definition: 'A person offering something for sale', definitionVi: 'Người bán', example: 'The vendor was helpful.', order: 17 },
        { word: 'Seller', phonetic: '/ˈse-lər/', definition: 'A person who sells something', definitionVi: 'Người bán', example: 'The seller was professional.', order: 18 },
        { word: 'Buyer', phonetic: '/ˈbī-ər/', definition: 'A person who purchases something', definitionVi: 'Người mua', example: 'The buyer was satisfied.', order: 19 },
        { word: 'Shopper', phonetic: '/ˈshä-pər/', definition: 'A person who is shopping', definitionVi: 'Người mua sắm', example: 'The shopper found a good deal.', order: 20 },
        { word: 'Shopping', phonetic: '/ˈshä-piŋ/', definition: 'The activity of buying goods', definitionVi: 'Mua sắm', example: 'I enjoy shopping.', order: 21 },
        { word: 'Mall', phonetic: '/ˈmȯl/', definition: 'A large shopping center', definitionVi: 'Trung tâm thương mại', example: 'Meet me at the mall.', order: 22 },
        { word: 'Shopping center', phonetic: '/ˈshä-piŋ ˈsen-tər/', definition: 'A group of shops in one area', definitionVi: 'Trung tâm mua sắm', example: 'The shopping center is crowded.', order: 23 },
        { word: 'Department store', phonetic: '/di-ˈpärt-mənt ˈstȯr/', definition: 'A large store selling various goods', definitionVi: 'Cửa hàng bách hóa', example: 'Shop at the department store.', order: 24 },
        { word: 'Boutique', phonetic: '/bü-ˈtēk/', definition: 'A small shop selling fashionable items', definitionVi: 'Cửa hàng thời trang', example: 'Visit the boutique.', order: 25 },
        { word: 'Outlet', phonetic: '/ˈau̇t-ˌlet/', definition: 'A store selling goods at reduced prices', definitionVi: 'Cửa hàng giảm giá', example: 'Shop at the outlet mall.', order: 26 },
        { word: 'Market', phonetic: '/ˈmär-kət/', definition: 'A place where goods are traded', definitionVi: 'Chợ', example: 'Buy fresh produce at the market.', order: 27 },
        { word: 'Supermarket', phonetic: '/ˈsü-pər-ˌmär-kət/', definition: 'A large self-service store', definitionVi: 'Siêu thị', example: 'Shop at the supermarket.', order: 28 },
        { word: 'Grocery store', phonetic: '/ˈgrō-s(ə-)rē ˈstȯr/', definition: 'A store selling food and household items', definitionVi: 'Cửa hàng tạp hóa', example: 'Stop at the grocery store.', order: 29 },
        { word: 'Convenience store', phonetic: '/kən-ˈvēn-yən(t)s ˈstȯr/', definition: 'A small store open long hours', definitionVi: 'Cửa hàng tiện lợi', example: 'Buy snacks at the convenience store.', order: 30 },
        { word: 'Online store', phonetic: '/ˈän-ˌlīn ˈstȯr/', definition: 'A retail website', definitionVi: 'Cửa hàng trực tuyến', example: 'Shop at the online store.', order: 31 },
        { word: 'E-commerce', phonetic: '/ˈē-ˌkä-mərs/', definition: 'Commercial transactions conducted online', definitionVi: 'Thương mại điện tử', example: 'E-commerce is growing.', order: 32 },
        { word: 'Product', phonetic: '/ˈprä-(ˌ)dəkt/', definition: 'An article manufactured for sale', definitionVi: 'Sản phẩm', example: 'This is a quality product.', order: 33 },
        { word: 'Item', phonetic: '/ˈī-təm/', definition: 'An individual article', definitionVi: 'Món hàng', example: 'Add items to your cart.', order: 34 },
        { word: 'Goods', phonetic: '/ˈgu̇dz/', definition: 'Merchandise or possessions', definitionVi: 'Hàng hóa', example: 'The goods arrived yesterday.', order: 35 },
        { word: 'Commodity', phonetic: '/kə-ˈmä-də-tē/', definition: 'A raw material or product', definitionVi: 'Hàng hóa', example: 'Oil is a valuable commodity.', order: 36 },
        { word: 'Brand', phonetic: '/ˈbrand/', definition: 'A type of product made by a company', definitionVi: 'Thương hiệu', example: 'This is a well-known brand.', order: 37 },
        { word: 'Label', phonetic: '/ˈlā-bəl/', definition: 'A small piece of paper attached to an item', definitionVi: 'Nhãn', example: 'Read the label carefully.', order: 38 },
        { word: 'Package', phonetic: '/ˈpa-kij/', definition: 'A wrapped or boxed item', definitionVi: 'Gói hàng', example: 'Open the package.', order: 39 },
        { word: 'Packaging', phonetic: '/ˈpa-kə-jiŋ/', definition: 'Materials used to wrap goods', definitionVi: 'Bao bì', example: 'The packaging is attractive.', order: 40 },
        { word: 'Box', phonetic: '/ˈbäks/', definition: 'A container with a flat base', definitionVi: 'Hộp', example: 'Put it in the box.', order: 41 },
        { word: 'Bag', phonetic: '/ˈbag/', definition: 'A flexible container', definitionVi: 'Túi', example: 'Carry items in a bag.', order: 42 },
        { word: 'Shopping bag', phonetic: '/ˈshä-piŋ ˈbag/', definition: 'A bag for carrying purchases', definitionVi: 'Túi mua sắm', example: 'Use a reusable shopping bag.', order: 43 },
        { word: 'Cart', phonetic: '/ˈkärt/', definition: 'A wheeled vehicle for carrying goods', definitionVi: 'Xe đẩy', example: 'Push the shopping cart.', order: 44 },
        { word: 'Shopping cart', phonetic: '/ˈshä-piŋ ˈkärt/', definition: 'A cart for shopping', definitionVi: 'Xe đẩy hàng', example: 'Get a shopping cart.', order: 45 },
        { word: 'Basket', phonetic: '/ˈbas-kət/', definition: 'A container for carrying items', definitionVi: 'Giỏ', example: 'Put items in the basket.', order: 46 },
        { word: 'Display', phonetic: '/di-ˈsplā/', definition: 'A presentation of goods', definitionVi: 'Trưng bày', example: 'The display is eye-catching.', order: 47 },
        { word: 'Shelf', phonetic: '/ˈshelf/', definition: 'A flat surface for storing items', definitionVi: 'Kệ', example: 'Items are on the shelf.', order: 48 },
        { word: 'Rack', phonetic: '/ˈrak/', definition: 'A framework for holding items', definitionVi: 'Giá', example: 'Hang clothes on the rack.', order: 49 },
        { word: 'Counter', phonetic: '/ˈkau̇n-tər/', definition: 'A surface for transactions', definitionVi: 'Quầy', example: 'Pay at the counter.', order: 50 },
        { word: 'Cash register', phonetic: '/ˈkash ˈre-jə-stər/', definition: 'A machine for recording sales', definitionVi: 'Máy tính tiền', example: 'The cash register is open.', order: 51 },
        { word: 'Checkout', phonetic: '/ˈche-ˌkau̇t/', definition: 'The place where payment is made', definitionVi: 'Quầy thanh toán', example: 'Go to the checkout.', order: 52 },
        { word: 'Cashier', phonetic: '/ka-ˈshir/', definition: 'A person who handles payments', definitionVi: 'Thu ngân', example: 'The cashier was friendly.', order: 53 },
        { word: 'Salesperson', phonetic: '/ˈsālz-ˌpər-sən/', definition: 'A person who sells goods', definitionVi: 'Nhân viên bán hàng', example: 'Ask the salesperson for help.', order: 54 },
        { word: 'Sales clerk', phonetic: '/ˈsālz ˈklərk/', definition: 'A person who assists customers', definitionVi: 'Nhân viên bán hàng', example: 'The sales clerk was helpful.', order: 55 },
        { word: 'Clerk', phonetic: '/ˈklərk/', definition: 'A person employed in an office or store', definitionVi: 'Nhân viên', example: 'The clerk helped me find it.', order: 56 },
        { word: 'Associate', phonetic: '/ə-ˈsō-shē-ət/', definition: 'A retail employee', definitionVi: 'Nhân viên', example: 'Ask the associate for assistance.', order: 57 },
        { word: 'Service', phonetic: '/ˈsər-vəs/', definition: 'The action of helping customers', definitionVi: 'Dịch vụ', example: 'Customer service is excellent.', order: 58 },
        { word: 'Customer service', phonetic: '/ˈkəs-tə-mər ˈsər-vəs/', definition: 'Assistance provided to customers', definitionVi: 'Dịch vụ khách hàng', example: 'Contact customer service.', order: 59 },
        { word: 'Assistance', phonetic: '/ə-ˈsis-tən(t)s/', definition: 'Help or support', definitionVi: 'Hỗ trợ', example: 'I need assistance.', order: 60 },
        { word: 'Help', phonetic: '/ˈhelp/', definition: 'Assistance or support', definitionVi: 'Giúp đỡ', example: 'Can I help you?', order: 61 },
        { word: 'Support', phonetic: '/sə-ˈpȯrt/', definition: 'Help or assistance', definitionVi: 'Hỗ trợ', example: 'We provide excellent support.', order: 62 },
        { word: 'Price', phonetic: '/ˈprīs/', definition: 'The amount of money expected', definitionVi: 'Giá', example: 'What is the price?', order: 63 },
        { word: 'Cost', phonetic: '/ˈkȯst/', definition: 'The amount required to pay', definitionVi: 'Chi phí', example: 'The cost is reasonable.', order: 64 },
        { word: 'Fee', phonetic: '/ˈfē/', definition: 'A payment for a service', definitionVi: 'Phí', example: 'There is no fee.', order: 65 },
        { word: 'Charge', phonetic: '/ˈchärj/', definition: 'A price asked for something', definitionVi: 'Phí', example: 'There is a delivery charge.', order: 66 },
        { word: 'Tax', phonetic: '/ˈtaks/', definition: 'A compulsory contribution', definitionVi: 'Thuế', example: 'The price includes tax.', order: 67 },
        { word: 'Total', phonetic: '/ˈtō-təl/', definition: 'The whole amount', definitionVi: 'Tổng cộng', example: 'Your total is $50.', order: 68 },
        { word: 'Amount', phonetic: '/ə-ˈmau̇nt/', definition: 'A quantity of something', definitionVi: 'Số tiền', example: 'Enter the amount.', order: 69 },
        { word: 'Sum', phonetic: '/ˈsəm/', definition: 'An amount of money', definitionVi: 'Tổng số', example: 'The sum is correct.', order: 70 },
        { word: 'Payment', phonetic: '/ˈpā-mənt/', definition: 'The action of paying', definitionVi: 'Thanh toán', example: 'Make a payment.', order: 71 },
        { word: 'Pay', phonetic: '/ˈpā/', definition: 'Give money for goods or services', definitionVi: 'Trả tiền', example: 'Pay at the counter.', order: 72 },
        { word: 'Cash', phonetic: '/ˈkash/', definition: 'Money in coins or notes', definitionVi: 'Tiền mặt', example: 'Pay in cash.', order: 73 },
        { word: 'Credit card', phonetic: '/ˈkre-dit ˈkärd/', definition: 'A card for purchasing on credit', definitionVi: 'Thẻ tín dụng', example: 'Pay with a credit card.', order: 74 },
        { word: 'Debit card', phonetic: '/ˈde-bət ˈkärd/', definition: 'A card for direct payment', definitionVi: 'Thẻ ghi nợ', example: 'Use your debit card.', order: 75 },
        { word: 'Check', phonetic: '/ˈchek/', definition: 'A written order to pay', definitionVi: 'Séc', example: 'Pay by check.', order: 76 },
        { word: 'Money order', phonetic: '/ˈmə-nē ˈȯr-dər/', definition: 'A payment order', definitionVi: 'Lệnh chuyển tiền', example: 'Send a money order.', order: 77 },
        { word: 'Gift card', phonetic: '/ˈgift ˈkärd/', definition: 'A prepaid card for purchases', definitionVi: 'Thẻ quà tặng', example: 'Use the gift card.', order: 78 },
        { word: 'Coupon', phonetic: '/ˈkü-ˌpän/', definition: 'A voucher entitling a discount', definitionVi: 'Phiếu giảm giá', example: 'Use this coupon for 10% off.', order: 79 },
        { word: 'Voucher', phonetic: '/ˈvau̇-chər/', definition: 'A document entitling a discount', definitionVi: 'Phiếu', example: 'Redeem the voucher.', order: 80 },
        { word: 'Promotion', phonetic: '/prə-ˈmō-shən/', definition: 'Activity that encourages sales', definitionVi: 'Khuyến mãi', example: 'The promotion ends tomorrow.', order: 81 },
        { word: 'Sale', phonetic: '/ˈsāl/', definition: 'An event where goods are sold at reduced prices', definitionVi: 'Giảm giá', example: 'Everything is on sale.', order: 82 },
        { word: 'Clearance', phonetic: '/ˈklir-ən(t)s/', definition: 'A sale to clear stock', definitionVi: 'Thanh lý', example: 'Clearance sale this weekend.', order: 83 },
        { word: 'Bargain', phonetic: '/ˈbär-gən/', definition: 'A thing bought at a low price', definitionVi: 'Món hời', example: 'This is a real bargain.', order: 84 },
        { word: 'Deal', phonetic: '/ˈdēl/', definition: 'An agreement or arrangement', definitionVi: 'Thỏa thuận', example: 'This is a great deal.', order: 85 },
        { word: 'Special', phonetic: '/ˈspe-shəl/', definition: 'A product offered at a reduced price', definitionVi: 'Đặc biệt', example: 'Today\'s special is $5.', order: 86 },
        { word: 'Offer', phonetic: '/ˈä-fər/', definition: 'A proposal to sell at a stated price', definitionVi: 'Đề nghị', example: 'We have a special offer.', order: 87 },
        { word: 'Return', phonetic: '/ri-ˈtərn/', definition: 'Give back a purchased item', definitionVi: 'Trả lại', example: 'Return the item within 30 days.', order: 88 },
        { word: 'Return policy', phonetic: '/ri-ˈtərn ˈpä-lə-sē/', definition: 'Rules for returning items', definitionVi: 'Chính sách đổi trả', example: 'Check the return policy.', order: 89 },
        { word: 'Exchange policy', phonetic: '/iks-ˈchānj ˈpä-lə-sē/', definition: 'Rules for exchanging items', definitionVi: 'Chính sách đổi hàng', example: 'Review the exchange policy.', order: 90 },
        { word: 'Warranty', phonetic: '/ˈwȯr-ən-tē/', definition: 'A written guarantee', definitionVi: 'Bảo hành', example: 'The product has a warranty.', order: 91 },
        { word: 'Guarantee', phonetic: '/ˌger-ən-ˈtē/', definition: 'A formal promise', definitionVi: 'Bảo đảm', example: 'We guarantee satisfaction.', order: 92 },
        { word: 'Quality', phonetic: '/ˈkwä-lə-tē/', definition: 'The standard of something', definitionVi: 'Chất lượng', example: 'We maintain high quality.', order: 93 },
        { word: 'Condition', phonetic: '/kən-ˈdi-shən/', definition: 'The state of something', definitionVi: 'Tình trạng', example: 'The item is in good condition.', order: 94 },
        { word: 'New', phonetic: '/ˈnü/', definition: 'Not previously used', definitionVi: 'Mới', example: 'This is a new product.', order: 95 },
        { word: 'Used', phonetic: '/ˈyüzd/', definition: 'Previously owned', definitionVi: 'Đã qua sử dụng', example: 'Buy used items.', order: 96 },
        { word: 'Second-hand', phonetic: '/ˈse-kən(d)-ˈhand/', definition: 'Previously owned', definitionVi: 'Đồ cũ', example: 'Shop for second-hand items.', order: 97 },
        { word: 'Defective', phonetic: '/di-ˈfek-tiv/', definition: 'Having a defect', definitionVi: 'Có lỗi', example: 'Return defective items.', order: 98 },
        { word: 'Damaged', phonetic: '/ˈda-mijd/', definition: 'Harmed or impaired', definitionVi: 'Bị hư hỏng', example: 'The item is damaged.', order: 99 },
        { word: 'Defect', phonetic: '/ˈdē-ˌfekt/', definition: 'A shortcoming or fault', definitionVi: 'Lỗi', example: 'The product has a defect.', order: 100 },
      ],
      'TOEIC Transportation': [
        { word: 'Commute', phonetic: '/kə-ˈmyüt/', definition: 'Travel some distance between home and work', definitionVi: 'Đi lại (từ nhà đến nơi làm việc)', example: 'My commute takes 30 minutes.', order: 1 },
        { word: 'Departure', phonetic: '/di-ˈpär-chər/', definition: 'The action of leaving', definitionVi: 'Khởi hành', example: 'Check the departure time.', order: 2 },
        { word: 'Arrival', phonetic: '/ə-ˈrī-vəl/', definition: 'The action of arriving', definitionVi: 'Đến nơi', example: 'The arrival is delayed.', order: 3 },
        { word: 'Luggage', phonetic: '/ˈlə-gij/', definition: 'Suitcases and bags containing personal belongings', definitionVi: 'Hành lý', example: 'Check your luggage at the counter.', order: 4 },
        { word: 'Ticket', phonetic: '/ˈti-kət/', definition: 'A piece of paper entitling the holder to admission', definitionVi: 'Vé', example: 'Buy a ticket online.', order: 5 },
        { word: 'Reservation', phonetic: '/ˌrez-ər-ˈvā-shən/', definition: 'The action of reserving something', definitionVi: 'Đặt chỗ', example: 'Make a reservation for the flight.', order: 6 },
        { word: 'Terminal', phonetic: '/ˈtər-mə-nəl/', definition: 'A building at an airport', definitionVi: 'Nhà ga', example: 'Go to terminal 3.', order: 7 },
        { word: 'Gate', phonetic: '/ˈgāt/', definition: 'A point of departure or arrival', definitionVi: 'Cổng', example: 'The gate number is 12.', order: 8 },
        { word: 'Delay', phonetic: '/di-ˈlā/', definition: 'Make something late or slow', definitionVi: 'Trì hoãn, chậm trễ', example: 'The flight is delayed by one hour.', order: 9 },
        { word: 'Cargo', phonetic: '/ˈkär-ˌgō/', definition: 'Goods carried on a ship, aircraft, or vehicle', definitionVi: 'Hàng hóa vận chuyển', example: 'The cargo arrived safely.', order: 10 },
        { word: 'Transportation', phonetic: '/ˌtran(t)s-pər-ˈtā-shən/', definition: 'The action of transporting', definitionVi: 'Vận chuyển', example: 'Public transportation is convenient.', order: 11 },
        { word: 'Transport', phonetic: '/ˈtran(t)s-ˌpȯrt/', definition: 'Take or carry from one place to another', definitionVi: 'Vận chuyển', example: 'Transport goods by truck.', order: 12 },
        { word: 'Travel', phonetic: '/ˈtra-vəl/', definition: 'Make a journey', definitionVi: 'Đi du lịch', example: 'I love to travel.', order: 13 },
        { word: 'Trip', phonetic: '/ˈtrip/', definition: 'A journey or excursion', definitionVi: 'Chuyến đi', example: 'Have a safe trip.', order: 14 },
        { word: 'Journey', phonetic: '/ˈjər-nē/', definition: 'An act of traveling', definitionVi: 'Hành trình', example: 'The journey was long.', order: 15 },
        { word: 'Route', phonetic: '/ˈrüt/', definition: 'A way or course taken', definitionVi: 'Tuyến đường', example: 'Take the shortest route.', order: 16 },
        { word: 'Destination', phonetic: '/ˌdes-tə-ˈnā-shən/', definition: 'The place to which someone is going', definitionVi: 'Điểm đến', example: 'What is your destination?', order: 17 },
        { word: 'Origin', phonetic: '/ˈȯr-ə-jən/', definition: 'The point where something begins', definitionVi: 'Xuất phát', example: 'The origin is New York.', order: 18 },
        { word: 'Airport', phonetic: '/ˈer-ˌpȯrt/', definition: 'A place where aircraft take off and land', definitionVi: 'Sân bay', example: 'Arrive at the airport early.', order: 19 },
        { word: 'Flight', phonetic: '/ˈflīt/', definition: 'A journey made by air', definitionVi: 'Chuyến bay', example: 'The flight is on time.', order: 20 },
        { word: 'Airline', phonetic: '/ˈer-ˌlīn/', definition: 'A company providing air transport', definitionVi: 'Hãng hàng không', example: 'Which airline are you flying?', order: 21 },
        { word: 'Aircraft', phonetic: '/ˈer-ˌkraft/', definition: 'A vehicle that can fly', definitionVi: 'Máy bay', example: 'The aircraft is ready.', order: 22 },
        { word: 'Plane', phonetic: '/ˈplān/', definition: 'An aircraft', definitionVi: 'Máy bay', example: 'The plane landed safely.', order: 23 },
        { word: 'Airplane', phonetic: '/ˈer-ˌplān/', definition: 'A powered flying vehicle', definitionVi: 'Máy bay', example: 'The airplane is large.', order: 24 },
        { word: 'Pilot', phonetic: '/ˈpī-lət/', definition: 'A person who operates an aircraft', definitionVi: 'Phi công', example: 'The pilot announced the delay.', order: 25 },
        { word: 'Crew', phonetic: '/ˈkrü/', definition: 'The people working on a vehicle', definitionVi: 'Phi hành đoàn', example: 'The crew was helpful.', order: 26 },
        { word: 'Flight attendant', phonetic: '/ˈflīt ə-ˈten-dənt/', definition: 'A person who serves passengers', definitionVi: 'Tiếp viên hàng không', example: 'Ask the flight attendant for help.', order: 27 },
        { word: 'Stewardess', phonetic: '/ˈstü-ər-dəs/', definition: 'A female flight attendant', definitionVi: 'Nữ tiếp viên', example: 'The stewardess was friendly.', order: 28 },
        { word: 'Passenger', phonetic: '/ˈpa-sən-jər/', definition: 'A person traveling in a vehicle', definitionVi: 'Hành khách', example: 'All passengers must board.', order: 29 },
        { word: 'Boarding', phonetic: '/ˈbȯr-diŋ/', definition: 'The action of getting on a vehicle', definitionVi: 'Lên tàu/máy bay', example: 'Boarding begins in 10 minutes.', order: 30 },
        { word: 'Board', phonetic: '/ˈbȯrd/', definition: 'Get on a vehicle', definitionVi: 'Lên', example: 'Board the plane now.', order: 31 },
        { word: 'Depart', phonetic: '/di-ˈpärt/', definition: 'Leave a place', definitionVi: 'Khởi hành', example: 'The flight departs at 3 PM.', order: 32 },
        { word: 'Arrive', phonetic: '/ə-ˈrīv/', definition: 'Reach a destination', definitionVi: 'Đến', example: 'The flight arrives at 5 PM.', order: 33 },
        { word: 'Land', phonetic: '/ˈland/', definition: 'Come down to the ground', definitionVi: 'Hạ cánh', example: 'The plane will land soon.', order: 34 },
        { word: 'Take off', phonetic: '/ˈtāk ˈȯf/', definition: 'Become airborne', definitionVi: 'Cất cánh', example: 'The plane takes off at 2 PM.', order: 35 },
        { word: 'Cancel', phonetic: '/ˈkan(t)-səl/', definition: 'Call off an event', definitionVi: 'Hủy', example: 'The flight was canceled.', order: 36 },
        { word: 'Cancellation', phonetic: '/ˌkan(t)-sə-ˈlā-shən/', definition: 'The action of canceling', definitionVi: 'Hủy bỏ', example: 'Check the cancellation policy.', order: 37 },
        { word: 'Schedule', phonetic: '/ˈske-jəl/', definition: 'A plan of events', definitionVi: 'Lịch trình', example: 'Check the flight schedule.', order: 38 },
        { word: 'Timetable', phonetic: '/ˈtīm-ˌtā-bəl/', definition: 'A schedule of times', definitionVi: 'Lịch trình', example: 'Check the timetable.', order: 39 },
        { word: 'On time', phonetic: '/ˈän ˈtīm/', definition: 'Punctual', definitionVi: 'Đúng giờ', example: 'The flight is on time.', order: 40 },
        { word: 'Delayed', phonetic: '/di-ˈlād/', definition: 'Made late', definitionVi: 'Bị trì hoãn', example: 'The flight is delayed.', order: 41 },
        { word: 'Early', phonetic: '/ˈər-lē/', definition: 'Before the expected time', definitionVi: 'Sớm', example: 'The flight arrived early.', order: 42 },
        { word: 'Late', phonetic: '/ˈlāt/', definition: 'After the expected time', definitionVi: 'Muộn', example: 'The flight is running late.', order: 43 },
        { word: 'Baggage', phonetic: '/ˈba-gij/', definition: 'Luggage', definitionVi: 'Hành lý', example: 'Check your baggage.', order: 44 },
        { word: 'Suitcase', phonetic: '/ˈsüt-ˌkās/', definition: 'A case for carrying clothes', definitionVi: 'Vali', example: 'Pack your suitcase.', order: 45 },
        { word: 'Carry-on', phonetic: '/ˈker-ē-ˌän/', definition: 'Baggage taken on board', definitionVi: 'Hành lý xách tay', example: 'Only one carry-on is allowed.', order: 46 },
        { word: 'Checked baggage', phonetic: '/ˈchekt ˈba-gij/', definition: 'Luggage stored in the cargo hold', definitionVi: 'Hành lý ký gửi', example: 'Check your baggage at the counter.', order: 47 },
        { word: 'Baggage claim', phonetic: '/ˈba-gij ˈklām/', definition: 'An area for collecting luggage', definitionVi: 'Khu vực nhận hành lý', example: 'Go to baggage claim.', order: 48 },
        { word: 'Conveyor belt', phonetic: '/kən-ˈvā-ər ˈbelt/', definition: 'A moving belt for transporting items', definitionVi: 'Băng chuyền', example: 'Get your bag from the conveyor belt.', order: 49 },
        { word: 'Customs', phonetic: '/ˈkəs-təmz/', definition: 'Government agency for imports', definitionVi: 'Hải quan', example: 'Go through customs.', order: 50 },
        { word: 'Immigration', phonetic: '/ˌi-mə-ˈgrā-shən/', definition: 'The action of entering a country', definitionVi: 'Nhập cư', example: 'Complete immigration procedures.', order: 51 },
        { word: 'Passport', phonetic: '/ˈpas-ˌpȯrt/', definition: 'An official document for travel', definitionVi: 'Hộ chiếu', example: 'Show your passport.', order: 52 },
        { word: 'Visa', phonetic: '/ˈvē-zə/', definition: 'An endorsement on a passport', definitionVi: 'Thị thực', example: 'Do you need a visa?', order: 53 },
        { word: 'Security', phonetic: '/si-ˈkyu̇r-ə-tē/', definition: 'Procedures to ensure safety', definitionVi: 'An ninh', example: 'Go through security.', order: 54 },
        { word: 'Security check', phonetic: '/si-ˈkyu̇r-ə-tē ˈchek/', definition: 'An inspection for safety', definitionVi: 'Kiểm tra an ninh', example: 'Complete the security check.', order: 55 },
        { word: 'Metal detector', phonetic: '/ˈmet-əl di-ˈtek-tər/', definition: 'A device for detecting metal', definitionVi: 'Máy dò kim loại', example: 'Walk through the metal detector.', order: 56 },
        { word: 'X-ray machine', phonetic: '/ˈeks-ˌrā mə-ˈshēn/', definition: 'A device for scanning baggage', definitionVi: 'Máy quét X-quang', example: 'Put your bag through the X-ray machine.', order: 57 },
        { word: 'Duty-free', phonetic: '/ˈdü-tē-ˈfrē/', definition: 'Exempt from import taxes', definitionVi: 'Miễn thuế', example: 'Shop at the duty-free store.', order: 58 },
        { word: 'Train', phonetic: '/ˈtrān/', definition: 'A series of connected railway cars', definitionVi: 'Tàu hỏa', example: 'Take the train to the city.', order: 59 },
        { word: 'Railway', phonetic: '/ˈrāl-ˌwā/', definition: 'A track for trains', definitionVi: 'Đường sắt', example: 'The railway is efficient.', order: 60 },
        { word: 'Railroad', phonetic: '/ˈrāl-ˌrōd/', definition: 'A track for trains', definitionVi: 'Đường sắt', example: 'The railroad connects cities.', order: 61 },
        { word: 'Station', phonetic: '/ˈstā-shən/', definition: 'A stopping place for trains', definitionVi: 'Ga', example: 'Meet me at the station.', order: 62 },
        { word: 'Platform', phonetic: '/ˈplat-ˌfȯrm/', definition: 'A raised area for boarding', definitionVi: 'Sân ga', example: 'Wait on platform 3.', order: 63 },
        { word: 'Subway', phonetic: '/ˈsəb-ˌwā/', definition: 'An underground railway', definitionVi: 'Tàu điện ngầm', example: 'Take the subway downtown.', order: 64 },
        { word: 'Metro', phonetic: '/ˈme-trō/', definition: 'An underground railway system', definitionVi: 'Tàu điện ngầm', example: 'Use the metro for convenience.', order: 65 },
        { word: 'Bus', phonetic: '/ˈbəs/', definition: 'A large motor vehicle for passengers', definitionVi: 'Xe buýt', example: 'Take the bus to work.', order: 66 },
        { word: 'Bus stop', phonetic: '/ˈbəs ˈstäp/', definition: 'A place where buses stop', definitionVi: 'Trạm xe buýt', example: 'Wait at the bus stop.', order: 67 },
        { word: 'Taxi', phonetic: '/ˈtak-sē/', definition: 'A car for hire', definitionVi: 'Taxi', example: 'Call a taxi.', order: 68 },
        { word: 'Cab', phonetic: '/ˈkab/', definition: 'A taxi', definitionVi: 'Taxi', example: 'Hail a cab.', order: 69 },
        { word: 'Uber', phonetic: '/ˈü-bər/', definition: 'A ride-sharing service', definitionVi: 'Uber', example: 'Order an Uber.', order: 70 },
        { word: 'Ride', phonetic: '/ˈrīd/', definition: 'A journey in a vehicle', definitionVi: 'Chuyến đi', example: 'Can I get a ride?', order: 71 },
        { word: 'Car', phonetic: '/ˈkär/', definition: 'A road vehicle', definitionVi: 'Xe hơi', example: 'Drive the car carefully.', order: 72 },
        { word: 'Vehicle', phonetic: '/ˈvē-ə-kəl/', definition: 'A thing used for transporting', definitionVi: 'Phương tiện', example: 'The vehicle is parked.', order: 73 },
        { word: 'Automobile', phonetic: '/ˈȯ-tə-mə-ˌbēl/', definition: 'A car', definitionVi: 'Ô tô', example: 'The automobile is modern.', order: 74 },
        { word: 'Driver', phonetic: '/ˈdrī-vər/', definition: 'A person who drives a vehicle', definitionVi: 'Tài xế', example: 'The driver was careful.', order: 75 },
        { word: 'Drive', phonetic: '/ˈdrīv/', definition: 'Operate a vehicle', definitionVi: 'Lái xe', example: 'Drive safely.', order: 76 },
        { word: 'Parking', phonetic: '/ˈpär-kiŋ/', definition: 'Space for parking vehicles', definitionVi: 'Đỗ xe', example: 'Find parking nearby.', order: 77 },
        { word: 'Park', phonetic: '/ˈpärk/', definition: 'Leave a vehicle temporarily', definitionVi: 'Đỗ', example: 'Park the car here.', order: 78 },
        { word: 'Parking lot', phonetic: '/ˈpär-kiŋ ˈlät/', definition: 'An area for parking', definitionVi: 'Bãi đỗ xe', example: 'The parking lot is full.', order: 79 },
        { word: 'Garage', phonetic: '/gə-ˈräzh/', definition: 'A building for parking vehicles', definitionVi: 'Nhà để xe', example: 'Park in the garage.', order: 80 },
        { word: 'Highway', phonetic: '/ˈhī-ˌwā/', definition: 'A main road', definitionVi: 'Đường cao tốc', example: 'Take the highway.', order: 81 },
        { word: 'Freeway', phonetic: '/ˈfrē-ˌwā/', definition: 'A divided highway', definitionVi: 'Đường cao tốc', example: 'Drive on the freeway.', order: 82 },
        { word: 'Road', phonetic: '/ˈrōd/', definition: 'A way for vehicles', definitionVi: 'Đường', example: 'The road is clear.', order: 83 },
        { word: 'Street', phonetic: '/ˈstrēt/', definition: 'A public road in a city', definitionVi: 'Phố', example: 'Walk down the street.', order: 84 },
        { word: 'Avenue', phonetic: '/ˈa-və-ˌnü/', definition: 'A wide street', definitionVi: 'Đại lộ', example: 'Turn onto Main Avenue.', order: 85 },
        { word: 'Boulevard', phonetic: '/ˈbu̇-lə-ˌvärd/', definition: 'A wide street', definitionVi: 'Đại lộ', example: 'Drive along the boulevard.', order: 86 },
        { word: 'Traffic', phonetic: '/ˈtra-fik/', definition: 'Vehicles moving on a road', definitionVi: 'Giao thông', example: 'There is heavy traffic.', order: 87 },
        { word: 'Traffic jam', phonetic: '/ˈtra-fik ˈjam/', definition: 'A line of stopped vehicles', definitionVi: 'Kẹt xe', example: 'We are stuck in a traffic jam.', order: 88 },
        { word: 'Congestion', phonetic: '/kən-ˈjes-chən/', definition: 'The state of being crowded', definitionVi: 'Tắc nghẽn', example: 'Traffic congestion is heavy.', order: 89 },
        { word: 'Rush hour', phonetic: '/ˈrəsh ˈau̇(-ə)r/', definition: 'A time of heavy traffic', definitionVi: 'Giờ cao điểm', example: 'Avoid rush hour.', order: 90 },
        { word: 'Speed', phonetic: '/ˈspēd/', definition: 'The rate of movement', definitionVi: 'Tốc độ', example: 'Reduce your speed.', order: 91 },
        { word: 'Speed limit', phonetic: '/ˈspēd ˈli-mət/', definition: 'The maximum allowed speed', definitionVi: 'Giới hạn tốc độ', example: 'Observe the speed limit.', order: 92 },
        { word: 'Accident', phonetic: '/ˈak-sə-dənt/', definition: 'An unfortunate incident', definitionVi: 'Tai nạn', example: 'There was an accident.', order: 93 },
        { word: 'Collision', phonetic: '/kə-ˈli-zhən/', definition: 'An instance of colliding', definitionVi: 'Va chạm', example: 'Avoid collisions.', order: 94 },
        { word: 'Breakdown', phonetic: '/ˈbrāk-ˌdau̇n/', definition: 'A mechanical failure', definitionVi: 'Hỏng', example: 'The car had a breakdown.', order: 95 },
        { word: 'Flat tire', phonetic: '/ˈflat ˈtī(-ə)r/', definition: 'A deflated tire', definitionVi: 'Lốp xẹp', example: 'I have a flat tire.', order: 96 },
        { word: 'Gas', phonetic: '/ˈgas/', definition: 'Fuel for vehicles', definitionVi: 'Xăng', example: 'Fill up with gas.', order: 97 },
        { word: 'Gas station', phonetic: '/ˈgas ˈstā-shən/', definition: 'A place selling fuel', definitionVi: 'Trạm xăng', example: 'Stop at the gas station.', order: 98 },
        { word: 'Fuel', phonetic: '/ˈfyü(-ə)l/', definition: 'Material used to produce energy', definitionVi: 'Nhiên liệu', example: 'The fuel tank is empty.', order: 99 },
        { word: 'Mileage', phonetic: '/ˈmī-lij/', definition: 'Distance traveled', definitionVi: 'Số dặm', example: 'Check the mileage.', order: 100 },
      ],
      'TOEIC Real Estate': [
        { word: 'Property', phonetic: '/ˈprä-pər-tē/', definition: 'A building or land owned by someone', definitionVi: 'Bất động sản', example: 'The property is for sale.', order: 1 },
        { word: 'Lease', phonetic: '/ˈlēs/', definition: 'A contract by which property is rented', definitionVi: 'Hợp đồng thuê', example: 'Sign a one-year lease.', order: 2 },
        { word: 'Tenant', phonetic: '/ˈte-nənt/', definition: 'A person who occupies land or property', definitionVi: 'Người thuê', example: 'The tenant pays rent monthly.', order: 3 },
        { word: 'Landlord', phonetic: '/ˈland-ˌlȯrd/', definition: 'A person who rents out property', definitionVi: 'Chủ nhà', example: 'Contact your landlord about repairs.', order: 4 },
        { word: 'Mortgage', phonetic: '/ˈmȯr-gij/', definition: 'A loan to buy property', definitionVi: 'Thế chấp', example: 'Apply for a mortgage loan.', order: 5 },
        { word: 'Furnished', phonetic: '/ˈfər-nisht/', definition: 'Equipped with furniture', definitionVi: 'Có nội thất', example: 'The apartment is fully furnished.', order: 6 },
        { word: 'Utilities', phonetic: '/yü-ˈti-lə-tēz/', definition: 'Services such as electricity, water, or gas', definitionVi: 'Tiện ích (điện, nước, gas)', example: 'Utilities are included in the rent.', order: 7 },
        { word: 'Deposit', phonetic: '/di-ˈpä-zət/', definition: 'A sum of money paid as security', definitionVi: 'Tiền đặt cọc', example: 'Pay a security deposit.', order: 8 },
        { word: 'Amenities', phonetic: '/ə-ˈme-nə-tēz/', definition: 'Desirable or useful features', definitionVi: 'Tiện nghi', example: 'The building has many amenities.', order: 9 },
        { word: 'Maintenance', phonetic: '/ˈmānt-nən(t)s/', definition: 'The process of preserving something', definitionVi: 'Bảo trì', example: 'Building maintenance is required.', order: 10 },
        { word: 'Real estate', phonetic: '/ˈrē(-ə)l i-ˈstāt/', definition: 'Property consisting of land and buildings', definitionVi: 'Bất động sản', example: 'He works in real estate.', order: 11 },
        { word: 'Estate', phonetic: '/i-ˈstāt/', definition: 'A property', definitionVi: 'Bất động sản', example: 'The estate is valuable.', order: 12 },
        { word: 'House', phonetic: '/ˈhau̇s/', definition: 'A building for human habitation', definitionVi: 'Nhà', example: 'Buy a house in the suburbs.', order: 13 },
        { word: 'Home', phonetic: '/ˈhōm/', definition: 'A place where one lives', definitionVi: 'Nhà', example: 'Welcome to my home.', order: 14 },
        { word: 'Apartment', phonetic: '/ə-ˈpärt-mənt/', definition: 'A set of rooms for living', definitionVi: 'Căn hộ', example: 'Rent an apartment downtown.', order: 15 },
        { word: 'Flat', phonetic: '/ˈflat/', definition: 'An apartment', definitionVi: 'Căn hộ', example: 'She lives in a flat.', order: 16 },
        { word: 'Condo', phonetic: '/ˈkän-ˌdō/', definition: 'A condominium', definitionVi: 'Căn hộ chung cư', example: 'Buy a condo in the city.', order: 17 },
        { word: 'Condominium', phonetic: '/ˌkän-də-ˈmi-nē-əm/', definition: 'A building with individually owned units', definitionVi: 'Chung cư', example: 'The condominium is modern.', order: 18 },
        { word: 'Townhouse', phonetic: '/ˈtau̇n-ˌhau̇s/', definition: 'A house in a row of similar houses', definitionVi: 'Nhà phố', example: 'Buy a townhouse.', order: 19 },
        { word: 'Villa', phonetic: '/ˈvi-lə/', definition: 'A large house', definitionVi: 'Biệt thự', example: 'Rent a villa for vacation.', order: 20 },
        { word: 'Mansion', phonetic: '/ˈman(t)-shən/', definition: 'A large impressive house', definitionVi: 'Biệt thự', example: 'The mansion is luxurious.', order: 21 },
        { word: 'Cottage', phonetic: '/ˈkä-tij/', definition: 'A small house', definitionVi: 'Nhà nhỏ', example: 'Stay in a cottage.', order: 22 },
        { word: 'Cabin', phonetic: '/ˈka-bən/', definition: 'A small wooden house', definitionVi: 'Nhà gỗ', example: 'Rent a cabin in the woods.', order: 23 },
        { word: 'Studio', phonetic: '/ˈstü-dē-ˌō/', definition: 'A one-room apartment', definitionVi: 'Phòng trọ', example: 'Live in a studio apartment.', order: 24 },
        { word: 'Loft', phonetic: '/ˈläft/', definition: 'A large open space', definitionVi: 'Gác xép', example: 'Convert the loft into a bedroom.', order: 25 },
        { word: 'Penthouse', phonetic: '/ˈpent-ˌhau̇s/', definition: 'An apartment on the top floor', definitionVi: 'Căn hộ tầng thượng', example: 'The penthouse has a great view.', order: 26 },
        { word: 'Duplex', phonetic: '/ˈdü-ˌpleks/', definition: 'A house with two units', definitionVi: 'Nhà hai tầng', example: 'Buy a duplex.', order: 27 },
        { word: 'Building', phonetic: '/ˈbil-diŋ/', definition: 'A structure with a roof and walls', definitionVi: 'Tòa nhà', example: 'The building is new.', order: 28 },
        { word: 'Structure', phonetic: '/ˈstrək-chər/', definition: 'A building or construction', definitionVi: 'Công trình', example: 'The structure is sound.', order: 29 },
        { word: 'Construction', phonetic: '/kən-ˈstrək-shən/', definition: 'The process of building', definitionVi: 'Xây dựng', example: 'Construction is underway.', order: 30 },
        { word: 'Architect', phonetic: '/ˈär-kə-ˌtekt/', definition: 'A person who designs buildings', definitionVi: 'Kiến trúc sư', example: 'Hire an architect.', order: 31 },
        { word: 'Architecture', phonetic: '/ˈär-kə-ˌtek-chər/', definition: 'The art of designing buildings', definitionVi: 'Kiến trúc', example: 'The architecture is modern.', order: 32 },
        { word: 'Design', phonetic: '/di-ˈzīn/', definition: 'A plan or drawing', definitionVi: 'Thiết kế', example: 'The design is innovative.', order: 33 },
        { word: 'Floor plan', phonetic: '/ˈflȯr ˈplan/', definition: 'A diagram of a room layout', definitionVi: 'Sơ đồ tầng', example: 'Review the floor plan.', order: 34 },
        { word: 'Blueprint', phonetic: '/ˈblü-ˌprint/', definition: 'A technical drawing', definitionVi: 'Bản vẽ', example: 'Check the blueprint.', order: 35 },
        { word: 'Room', phonetic: '/ˈrüm/', definition: 'A space enclosed by walls', definitionVi: 'Phòng', example: 'The room is spacious.', order: 36 },
        { word: 'Bedroom', phonetic: '/ˈbed-ˌrüm/', definition: 'A room for sleeping', definitionVi: 'Phòng ngủ', example: 'The bedroom is large.', order: 37 },
        { word: 'Bathroom', phonetic: '/ˈbath-ˌrüm/', definition: 'A room with a toilet and sink', definitionVi: 'Phòng tắm', example: 'The bathroom is clean.', order: 38 },
        { word: 'Kitchen', phonetic: '/ˈkich-ən/', definition: 'A room for cooking', definitionVi: 'Nhà bếp', example: 'The kitchen is well-equipped.', order: 39 },
        { word: 'Living room', phonetic: '/ˈli-viŋ ˈrüm/', definition: 'A room for relaxing', definitionVi: 'Phòng khách', example: 'The living room is comfortable.', order: 40 },
        { word: 'Dining room', phonetic: '/ˈdī-niŋ ˈrüm/', definition: 'A room for eating', definitionVi: 'Phòng ăn', example: 'The dining room is elegant.', order: 41 },
        { word: 'Office', phonetic: '/ˈä-fəs/', definition: 'A room for work', definitionVi: 'Văn phòng', example: 'Set up a home office.', order: 42 },
        { word: 'Study', phonetic: '/ˈstə-dē/', definition: 'A room for reading or work', definitionVi: 'Phòng học', example: 'The study is quiet.', order: 43 },
        { word: 'Garage', phonetic: '/gə-ˈräzh/', definition: 'A building for parking vehicles', definitionVi: 'Nhà để xe', example: 'Park in the garage.', order: 44 },
        { word: 'Basement', phonetic: '/ˈbās-mənt/', definition: 'A floor below ground level', definitionVi: 'Tầng hầm', example: 'Store items in the basement.', order: 45 },
        { word: 'Attic', phonetic: '/ˈa-tik/', definition: 'A space under the roof', definitionVi: 'Gác mái', example: 'Store boxes in the attic.', order: 46 },
        { word: 'Balcony', phonetic: '/ˈbal-kə-nē/', definition: 'A platform projecting from a wall', definitionVi: 'Ban công', example: 'Enjoy the view from the balcony.', order: 47 },
        { word: 'Patio', phonetic: '/ˈpa-tē-ˌō/', definition: 'A paved area for outdoor dining', definitionVi: 'Sân', example: 'Dine on the patio.', order: 48 },
        { word: 'Deck', phonetic: '/ˈdek/', definition: 'A wooden platform', definitionVi: 'Sàn gỗ', example: 'Relax on the deck.', order: 49 },
        { word: 'Yard', phonetic: '/ˈyärd/', definition: 'An area of ground', definitionVi: 'Sân', example: 'Play in the yard.', order: 50 },
        { word: 'Garden', phonetic: '/ˈgär-dən/', definition: 'A plot for growing plants', definitionVi: 'Vườn', example: 'Tend to the garden.', order: 51 },
        { word: 'Lawn', phonetic: '/ˈlȯn/', definition: 'An area of grass', definitionVi: 'Bãi cỏ', example: 'Mow the lawn.', order: 52 },
        { word: 'Fence', phonetic: '/ˈfen(t)s/', definition: 'A barrier enclosing an area', definitionVi: 'Hàng rào', example: 'Build a fence around the yard.', order: 53 },
        { word: 'Gate', phonetic: '/ˈgāt/', definition: 'A hinged barrier', definitionVi: 'Cổng', example: 'Open the gate.', order: 54 },
        { word: 'Driveway', phonetic: '/ˈdrīv-ˌwā/', definition: 'A private road to a house', definitionVi: 'Đường lái xe', example: 'Park in the driveway.', order: 55 },
        { word: 'Sidewalk', phonetic: '/ˈsīd-ˌwȯk/', definition: 'A paved path for pedestrians', definitionVi: 'Vỉa hè', example: 'Walk on the sidewalk.', order: 56 },
        { word: 'Street', phonetic: '/ˈstrēt/', definition: 'A public road', definitionVi: 'Phố', example: 'The street is quiet.', order: 57 },
        { word: 'Neighborhood', phonetic: '/ˈnā-bər-ˌhu̇d/', definition: 'A district or community', definitionVi: 'Khu phố', example: 'This is a safe neighborhood.', order: 58 },
        { word: 'Area', phonetic: '/ˈer-ē-ə/', definition: 'A region or district', definitionVi: 'Khu vực', example: 'This is a nice area.', order: 59 },
        { word: 'Location', phonetic: '/lō-ˈkā-shən/', definition: 'A particular place', definitionVi: 'Vị trí', example: 'The location is convenient.', order: 60 },
        { word: 'Address', phonetic: '/ə-ˈdres/', definition: 'The particulars of where someone lives', definitionVi: 'Địa chỉ', example: 'What is your address?', order: 61 },
        { word: 'Rent', phonetic: '/ˈrent/', definition: 'A payment for the use of property', definitionVi: 'Tiền thuê', example: 'Pay rent monthly.', order: 62 },
        { word: 'Rental', phonetic: '/ˈren-təl/', definition: 'An amount paid as rent', definitionVi: 'Tiền thuê', example: 'The rental is affordable.', order: 63 },
        { word: 'Rent out', phonetic: '/ˈrent ˈau̇t/', definition: 'Allow someone to use property for payment', definitionVi: 'Cho thuê', example: 'Rent out the apartment.', order: 64 },
        { word: 'Rental property', phonetic: '/ˈren-təl ˈprä-pər-tē/', definition: 'Property available for rent', definitionVi: 'Bất động sản cho thuê', example: 'Manage rental properties.', order: 65 },
        { word: 'Renter', phonetic: '/ˈren-tər/', definition: 'A person who rents', definitionVi: 'Người thuê', example: 'The renter is responsible.', order: 66 },
        { word: 'Rental agreement', phonetic: '/ˈren-təl ə-ˈgrē-mənt/', definition: 'A contract for renting', definitionVi: 'Hợp đồng thuê', example: 'Sign the rental agreement.', order: 67 },
        { word: 'Rental period', phonetic: '/ˈren-təl ˈpir-ē-əd/', definition: 'The duration of a rental', definitionVi: 'Thời hạn thuê', example: 'The rental period is one year.', order: 68 },
        { word: 'Monthly rent', phonetic: '/ˈmən(t)th-lē ˈrent/', definition: 'Rent paid each month', definitionVi: 'Tiền thuê hàng tháng', example: 'Monthly rent is $1000.', order: 69 },
        { word: 'Security deposit', phonetic: '/si-ˈkyu̇r-ə-tē di-ˈpä-zət/', definition: 'Money held as security', definitionVi: 'Tiền đặt cọc', example: 'Pay a security deposit.', order: 70 },
        { word: 'Down payment', phonetic: '/ˈdau̇n ˈpā-mənt/', definition: 'An initial payment', definitionVi: 'Tiền đặt cọc', example: 'Make a down payment.', order: 71 },
        { word: 'First month\'s rent', phonetic: '/ˈfərst ˈmən(t)ths ˈrent/', definition: 'Rent for the first month', definitionVi: 'Tiền thuê tháng đầu', example: 'Pay first month\'s rent.', order: 72 },
        { word: 'Last month\'s rent', phonetic: '/ˈlast ˈmən(t)ths ˈrent/', definition: 'Rent for the last month', definitionVi: 'Tiền thuê tháng cuối', example: 'Pay last month\'s rent.', order: 73 },
        { word: 'Pet deposit', phonetic: '/ˈpet di-ˈpä-zət/', definition: 'A deposit for having pets', definitionVi: 'Tiền đặt cọc thú cưng', example: 'Pay a pet deposit.', order: 74 },
        { word: 'Application fee', phonetic: '/ˌa-plə-ˈkā-shən ˈfē/', definition: 'A fee for applying', definitionVi: 'Phí đăng ký', example: 'Pay the application fee.', order: 75 },
        { word: 'Credit check', phonetic: '/ˈkre-dit ˈchek/', definition: 'An examination of credit history', definitionVi: 'Kiểm tra tín dụng', example: 'Pass a credit check.', order: 76 },
        { word: 'Background check', phonetic: '/ˈbak-ˌgrau̇nd ˈchek/', definition: 'An investigation of history', definitionVi: 'Kiểm tra lý lịch', example: 'Complete a background check.', order: 77 },
        { word: 'Reference', phonetic: '/ˈre-fərn(t)s/', definition: 'A person who can vouch for someone', definitionVi: 'Người tham khảo', example: 'Provide references.', order: 78 },
        { word: 'Application', phonetic: '/ˌa-plə-ˈkā-shən/', definition: 'A formal request', definitionVi: 'Đơn đăng ký', example: 'Submit your application.', order: 79 },
        { word: 'Approval', phonetic: '/ə-ˈprü-vəl/', definition: 'The action of accepting', definitionVi: 'Phê duyệt', example: 'Wait for approval.', order: 80 },
        { word: 'Move in', phonetic: '/ˈmüv ˈin/', definition: 'Begin living in a new place', definitionVi: 'Dọn vào', example: 'Move in next week.', order: 81 },
        { word: 'Move out', phonetic: '/ˈmüv ˈau̇t/', definition: 'Leave a place of residence', definitionVi: 'Dọn ra', example: 'Move out by the end of the month.', order: 82 },
        { word: 'Eviction', phonetic: '/i-ˈvik-shən/', definition: 'The action of expelling a tenant', definitionVi: 'Trục xuất', example: 'Face eviction for non-payment.', order: 83 },
        { word: 'Evict', phonetic: '/i-ˈvikt/', definition: 'Expel a tenant', definitionVi: 'Trục xuất', example: 'The landlord may evict.', order: 84 },
        { word: 'Renewal', phonetic: '/ri-ˈnü-əl/', definition: 'The action of extending a lease', definitionVi: 'Gia hạn', example: 'Request a lease renewal.', order: 85 },
        { word: 'Renew', phonetic: '/ri-ˈnü/', definition: 'Extend the period of validity', definitionVi: 'Gia hạn', example: 'Renew the lease.', order: 86 },
        { word: 'Termination', phonetic: '/ˌtər-mə-ˈnā-shən/', definition: 'The action of ending something', definitionVi: 'Chấm dứt', example: 'Notice of termination.', order: 87 },
        { word: 'Terminate', phonetic: '/ˈtər-mə-ˌnāt/', definition: 'Bring to an end', definitionVi: 'Chấm dứt', example: 'Terminate the lease.', order: 88 },
        { word: 'Notice', phonetic: '/ˈnō-təs/', definition: 'A formal notification', definitionVi: 'Thông báo', example: 'Give 30 days notice.', order: 89 },
        { word: 'Notice period', phonetic: '/ˈnō-təs ˈpir-ē-əd/', definition: 'The time before termination', definitionVi: 'Thời gian thông báo', example: 'The notice period is 30 days.', order: 90 },
        { word: 'Vacate', phonetic: '/ˈvā-ˌkāt/', definition: 'Leave a place', definitionVi: 'Rời khỏi', example: 'Vacate the premises.', order: 91 },
        { word: 'Vacant', phonetic: '/ˈvā-kənt/', definition: 'Empty or unoccupied', definitionVi: 'Trống', example: 'The apartment is vacant.', order: 92 },
        { word: 'Occupied', phonetic: '/ˈä-kyə-ˌpīd/', definition: 'Being used or lived in', definitionVi: 'Có người ở', example: 'The unit is occupied.', order: 93 },
        { word: 'Available', phonetic: '/ə-ˈvā-lə-bəl/', definition: 'Able to be used', definitionVi: 'Có sẵn', example: 'The apartment is available.', order: 94 },
        { word: 'For rent', phonetic: '/ˈfȯr ˈrent/', definition: 'Available to rent', definitionVi: 'Cho thuê', example: 'The house is for rent.', order: 95 },
        { word: 'For sale', phonetic: '/ˈfȯr ˈsāl/', definition: 'Available to buy', definitionVi: 'Bán', example: 'The property is for sale.', order: 96 },
        { word: 'Sale', phonetic: '/ˈsāl/', definition: 'The exchange of property for money', definitionVi: 'Bán', example: 'The sale was completed.', order: 97 },
        { word: 'Buy', phonetic: '/ˈbī/', definition: 'Obtain in exchange for payment', definitionVi: 'Mua', example: 'Buy the property.', order: 98 },
        { word: 'Sell', phonetic: '/ˈsel/', definition: 'Give in exchange for money', definitionVi: 'Bán', example: 'Sell the house.', order: 99 },
        { word: 'Purchase', phonetic: '/ˈpər-chəs/', definition: 'The action of buying', definitionVi: 'Mua', example: 'Complete the purchase.', order: 100 },
      ],
      'TOEIC Manufacturing': [
        { word: 'Production', phonetic: '/prə-ˈdək-shən/', definition: 'The action of making or manufacturing', definitionVi: 'Sản xuất', example: 'Increase production capacity.', order: 1 },
        { word: 'Assembly', phonetic: '/ə-ˈsem-blē/', definition: 'The action of fitting together parts', definitionVi: 'Lắp ráp', example: 'The assembly line is efficient.', order: 2 },
        { word: 'Quality', phonetic: '/ˈkwä-lə-tē/', definition: 'The standard of something', definitionVi: 'Chất lượng', example: 'Check the quality of products.', order: 3 },
        { word: 'Defect', phonetic: '/ˈdē-ˌfekt/', definition: 'A shortcoming or fault', definitionVi: 'Lỗi, khuyết điểm', example: 'The product has a defect.', order: 4 },
        { word: 'Warehouse', phonetic: '/ˈwer-ˌhau̇s/', definition: 'A large building for storing goods', definitionVi: 'Kho hàng', example: 'Store items in the warehouse.', order: 5 },
        { word: 'Inventory', phonetic: '/ˈin-vən-ˌtȯr-ē/', definition: 'A complete list of items', definitionVi: 'Hàng tồn kho', example: 'Take inventory monthly.', order: 6 },
        { word: 'Equipment', phonetic: '/i-ˈkwip-mənt/', definition: 'The necessary items for a purpose', definitionVi: 'Thiết bị', example: 'The equipment needs maintenance.', order: 7 },
        { word: 'Machinery', phonetic: '/mə-ˈshē-nə-rē/', definition: 'Machines collectively', definitionVi: 'Máy móc', example: 'The machinery is automated.', order: 8 },
        { word: 'Efficiency', phonetic: '/i-ˈfi-shən-sē/', definition: 'The state of achieving maximum productivity', definitionVi: 'Hiệu quả', example: 'Improve production efficiency.', order: 9 },
        { word: 'Output', phonetic: '/ˈau̇t-ˌpu̇t/', definition: 'The amount of something produced', definitionVi: 'Sản lượng', example: 'Daily output increased by 15%.', order: 10 },
        { word: 'Manufacturing', phonetic: '/ˌman-yə-ˈfak-chər-iŋ/', definition: 'The process of making goods', definitionVi: 'Sản xuất', example: 'Manufacturing is our core business.', order: 11 },
        { word: 'Manufacture', phonetic: '/ˌman-yə-ˈfak-chər/', definition: 'Make goods on a large scale', definitionVi: 'Sản xuất', example: 'We manufacture electronics.', order: 12 },
        { word: 'Manufacturer', phonetic: '/ˌman-yə-ˈfak-chər-ər/', definition: 'A company that makes goods', definitionVi: 'Nhà sản xuất', example: 'The manufacturer recalled the product.', order: 13 },
        { word: 'Factory', phonetic: '/ˈfak-t(ə-)rē/', definition: 'A building where goods are made', definitionVi: 'Nhà máy', example: 'Work at the factory.', order: 14 },
        { word: 'Plant', phonetic: '/ˈplant/', definition: 'A factory', definitionVi: 'Nhà máy', example: 'The plant is modern.', order: 15 },
        { word: 'Facility', phonetic: '/fə-ˈsi-lə-tē/', definition: 'A place for a particular activity', definitionVi: 'Cơ sở', example: 'The facility is well-equipped.', order: 16 },
        { word: 'Workshop', phonetic: '/ˈwərk-ˌshäp/', definition: 'A room for making or repairing', definitionVi: 'Xưởng', example: 'Work in the workshop.', order: 17 },
        { word: 'Workshop', phonetic: '/ˈwərk-ˌshäp/', definition: 'A room for making or repairing', definitionVi: 'Xưởng', example: 'Work in the workshop.', order: 18 },
        { word: 'Assembly line', phonetic: '/ə-ˈsem-blē ˈlīn/', definition: 'A sequence of workers and machines', definitionVi: 'Dây chuyền lắp ráp', example: 'The assembly line is efficient.', order: 19 },
        { word: 'Production line', phonetic: '/prə-ˈdək-shən ˈlīn/', definition: 'A sequence of operations', definitionVi: 'Dây chuyền sản xuất', example: 'The production line is automated.', order: 20 },
        { word: 'Process', phonetic: '/ˈprä-ˌses/', definition: 'A series of actions', definitionVi: 'Quy trình', example: 'Improve the process.', order: 21 },
        { word: 'Procedure', phonetic: '/prə-ˈsē-jər/', definition: 'An established way of doing something', definitionVi: 'Thủ tục', example: 'Follow the procedure.', order: 22 },
        { word: 'Method', phonetic: '/ˈme-thəd/', definition: 'A way of doing something', definitionVi: 'Phương pháp', example: 'Use a new method.', order: 23 },
        { word: 'Technique', phonetic: '/tek-ˈnēk/', definition: 'A way of carrying out a task', definitionVi: 'Kỹ thuật', example: 'Master the technique.', order: 24 },
        { word: 'System', phonetic: '/ˈsis-təm/', definition: 'A set of connected things', definitionVi: 'Hệ thống', example: 'The system is efficient.', order: 25 },
        { word: 'Operation', phonetic: '/ˌä-pə-ˈrā-shən/', definition: 'The action of functioning', definitionVi: 'Vận hành', example: 'The operation is smooth.', order: 26 },
        { word: 'Operate', phonetic: '/ˈä-pə-ˌrāt/', definition: 'Function or work', definitionVi: 'Vận hành', example: 'Operate the machine safely.', order: 27 },
        { word: 'Machine', phonetic: '/mə-ˈshēn/', definition: 'A device using mechanical power', definitionVi: 'Máy', example: 'The machine is running.', order: 28 },
        { word: 'Device', phonetic: '/di-ˈvīs/', definition: 'A piece of equipment', definitionVi: 'Thiết bị', example: 'The device is reliable.', order: 29 },
        { word: 'Tool', phonetic: '/ˈtül/', definition: 'A device for carrying out work', definitionVi: 'Công cụ', example: 'Use the right tool.', order: 30 },
        { word: 'Instrument', phonetic: '/ˈin(t)-strə-mənt/', definition: 'A tool or implement', definitionVi: 'Dụng cụ', example: 'The instrument is precise.', order: 31 },
        { word: 'Apparatus', phonetic: '/ˌa-pə-ˈrat-əs/', definition: 'Technical equipment', definitionVi: 'Thiết bị', example: 'The apparatus is complex.', order: 32 },
        { word: 'Automation', phonetic: '/ˌȯ-tə-ˈmā-shən/', definition: 'The use of automatic equipment', definitionVi: 'Tự động hóa', example: 'Automation increases efficiency.', order: 33 },
        { word: 'Automated', phonetic: '/ˈȯ-tə-ˌmā-təd/', definition: 'Operated by automation', definitionVi: 'Tự động', example: 'The system is automated.', order: 34 },
        { word: 'Automatic', phonetic: '/ˌȯ-tə-ˈma-tik/', definition: 'Working by itself', definitionVi: 'Tự động', example: 'The machine is automatic.', order: 35 },
        { word: 'Manual', phonetic: '/ˈman-yə-wəl/', definition: 'Done by hand', definitionVi: 'Thủ công', example: 'Manual labor is required.', order: 36 },
        { word: 'Labor', phonetic: '/ˈlā-bər/', definition: 'Work, especially physical work', definitionVi: 'Lao động', example: 'Reduce manual labor.', order: 37 },
        { word: 'Workforce', phonetic: '/ˈwərk-ˌfȯrs/', definition: 'The people engaged in work', definitionVi: 'Lực lượng lao động', example: 'The workforce is skilled.', order: 38 },
        { word: 'Worker', phonetic: '/ˈwər-kər/', definition: 'A person who works', definitionVi: 'Công nhân', example: 'The worker is experienced.', order: 39 },
        { word: 'Employee', phonetic: '/im-ˈplȯi-ē/', definition: 'A person employed for wages', definitionVi: 'Nhân viên', example: 'All employees must attend.', order: 40 },
        { word: 'Staff', phonetic: '/ˈstaf/', definition: 'All the people employed', definitionVi: 'Nhân viên', example: 'The staff is dedicated.', order: 41 },
        { word: 'Personnel', phonetic: '/ˌpər-sə-ˈnel/', definition: 'People employed in an organization', definitionVi: 'Nhân sự', example: 'The personnel department handles hiring.', order: 42 },
        { word: 'Supervisor', phonetic: '/ˈsü-pər-ˌvī-zər/', definition: 'A person who supervises', definitionVi: 'Người giám sát', example: 'Report to your supervisor.', order: 43 },
        { word: 'Foreman', phonetic: '/ˈfȯr-mən/', definition: 'A worker in charge of others', definitionVi: 'Tổ trưởng', example: 'The foreman oversees production.', order: 44 },
        { word: 'Manager', phonetic: '/ˈma-ni-jər/', definition: 'A person responsible for control', definitionVi: 'Người quản lý', example: 'The manager approved the plan.', order: 45 },
        { word: 'Shift', phonetic: '/ˈshift/', definition: 'A period of work', definitionVi: 'Ca làm việc', example: 'Work the night shift.', order: 46 },
        { word: 'Day shift', phonetic: '/ˈdā ˈshift/', definition: 'Work during the day', definitionVi: 'Ca ngày', example: 'I work the day shift.', order: 47 },
        { word: 'Night shift', phonetic: '/ˈnīt ˈshift/', definition: 'Work during the night', definitionVi: 'Ca đêm', example: 'The night shift is difficult.', order: 48 },
        { word: 'Overtime', phonetic: '/ˈō-vər-ˌtīm/', definition: 'Time worked beyond normal hours', definitionVi: 'Làm thêm giờ', example: 'Work overtime for extra pay.', order: 49 },
        { word: 'Schedule', phonetic: '/ˈske-jəl/', definition: 'A plan of events', definitionVi: 'Lịch trình', example: 'Check the production schedule.', order: 50 },
        { word: 'Timetable', phonetic: '/ˈtīm-ˌtā-bəl/', definition: 'A schedule of times', definitionVi: 'Lịch trình', example: 'Follow the timetable.', order: 51 },
        { word: 'Deadline', phonetic: '/ˈded-ˌlīn/', definition: 'A time limit', definitionVi: 'Hạn chót', example: 'Meet the deadline.', order: 52 },
        { word: 'Target', phonetic: '/ˈtär-gət/', definition: 'A goal or objective', definitionVi: 'Mục tiêu', example: 'Reach the production target.', order: 53 },
        { word: 'Goal', phonetic: '/ˈgōl/', definition: 'An aim or desired result', definitionVi: 'Mục tiêu', example: 'Achieve the goal.', order: 54 },
        { word: 'Objective', phonetic: '/əb-ˈjek-tiv/', definition: 'A thing aimed at', definitionVi: 'Mục tiêu', example: 'The objective is clear.', order: 55 },
        { word: 'Quota', phonetic: '/ˈkwō-tə/', definition: 'A fixed share', definitionVi: 'Hạn ngạch', example: 'Meet the production quota.', order: 56 },
        { word: 'Capacity', phonetic: '/kə-ˈpa-sə-tē/', definition: 'The maximum amount', definitionVi: 'Công suất', example: 'Increase production capacity.', order: 57 },
        { word: 'Volume', phonetic: '/ˈväl-yəm/', definition: 'The amount of something', definitionVi: 'Khối lượng', example: 'Increase production volume.', order: 58 },
        { word: 'Quantity', phonetic: '/ˈkwän-tə-tē/', definition: 'The amount of something', definitionVi: 'Số lượng', example: 'Produce in large quantities.', order: 59 },
        { word: 'Amount', phonetic: '/ə-ˈmau̇nt/', definition: 'A quantity', definitionVi: 'Số lượng', example: 'The amount is sufficient.', order: 60 },
        { word: 'Batch', phonetic: '/ˈbach/', definition: 'A quantity produced at one time', definitionVi: 'Lô', example: 'Process the batch.', order: 61 },
        { word: 'Lot', phonetic: '/ˈlät/', definition: 'A batch of goods', definitionVi: 'Lô hàng', example: 'Check the lot number.', order: 62 },
        { word: 'Unit', phonetic: '/ˈyü-nət/', definition: 'An individual item', definitionVi: 'Đơn vị', example: 'Produce 1000 units per day.', order: 63 },
        { word: 'Piece', phonetic: '/ˈpēs/', definition: 'A single item', definitionVi: 'Mảnh', example: 'Assemble each piece carefully.', order: 64 },
        { word: 'Part', phonetic: '/ˈpärt/', definition: 'A component of something', definitionVi: 'Bộ phận', example: 'Order replacement parts.', order: 65 },
        { word: 'Component', phonetic: '/kəm-ˈpō-nənt/', definition: 'A part of something', definitionVi: 'Thành phần', example: 'The component is defective.', order: 66 },
        { word: 'Material', phonetic: '/mə-ˈtir-ē-əl/', definition: 'The matter from which something is made', definitionVi: 'Vật liệu', example: 'Order raw materials.', order: 67 },
        { word: 'Raw material', phonetic: '/ˈrȯ mə-ˈtir-ē-əl/', definition: 'Basic material used in production', definitionVi: 'Nguyên liệu thô', example: 'Source raw materials.', order: 68 },
        { word: 'Supply', phonetic: '/sə-ˈplī/', definition: 'A stock of something', definitionVi: 'Cung cấp', example: 'Ensure adequate supply.', order: 69 },
        { word: 'Stock', phonetic: '/ˈstäk/', definition: 'A supply of goods', definitionVi: 'Hàng tồn kho', example: 'Check stock levels.', order: 70 },
        { word: 'Storage', phonetic: '/ˈstȯr-ij/', definition: 'Space for storing', definitionVi: 'Kho', example: 'Use storage efficiently.', order: 71 },
        { word: 'Store', phonetic: '/ˈstȯr/', definition: 'Keep for future use', definitionVi: 'Lưu trữ', example: 'Store materials safely.', order: 72 },
        { word: 'Storeroom', phonetic: '/ˈstȯr-ˌrüm/', definition: 'A room for storing items', definitionVi: 'Kho', example: 'Check the storeroom.', order: 73 },
        { word: 'Stockroom', phonetic: '/ˈstäk-ˌrüm/', definition: 'A room for storing stock', definitionVi: 'Kho', example: 'Organize the stockroom.', order: 74 },
        { word: 'Distribution', phonetic: '/ˌdis-trə-ˈbyü-shən/', definition: 'The action of distributing', definitionVi: 'Phân phối', example: 'Improve distribution channels.', order: 75 },
        { word: 'Distribute', phonetic: '/di-ˈstri-byüt/', definition: 'Give shares to a number of recipients', definitionVi: 'Phân phối', example: 'Distribute products to retailers.', order: 76 },
        { word: 'Delivery', phonetic: '/di-ˈli-və-rē/', definition: 'The action of delivering', definitionVi: 'Giao hàng', example: 'Schedule the delivery.', order: 77 },
        { word: 'Deliver', phonetic: '/di-ˈli-vər/', definition: 'Bring and hand over', definitionVi: 'Giao', example: 'Deliver the goods on time.', order: 78 },
        { word: 'Shipment', phonetic: '/ˈship-mənt/', definition: 'A quantity of goods shipped', definitionVi: 'Lô hàng', example: 'The shipment arrived.', order: 79 },
        { word: 'Ship', phonetic: '/ˈship/', definition: 'Send by ship or other means', definitionVi: 'Vận chuyển', example: 'Ship the order today.', order: 80 },
        { word: 'Shipping', phonetic: '/ˈshi-piŋ/', definition: 'The action of transporting goods', definitionVi: 'Vận chuyển', example: 'Calculate shipping costs.', order: 81 },
        { word: 'Freight', phonetic: '/ˈfrāt/', definition: 'Goods transported in bulk', definitionVi: 'Hàng hóa', example: 'The freight is heavy.', order: 82 },
        { word: 'Cargo', phonetic: '/ˈkär-ˌgō/', definition: 'Goods carried on a vehicle', definitionVi: 'Hàng hóa', example: 'Load the cargo.', order: 83 },
        { word: 'Load', phonetic: '/ˈlōd/', definition: 'Put a load on or in', definitionVi: 'Chất hàng', example: 'Load the truck.', order: 84 },
        { word: 'Unload', phonetic: '/ˌən-ˈlōd/', definition: 'Remove a load', definitionVi: 'Dỡ hàng', example: 'Unload the shipment.', order: 85 },
        { word: 'Packaging', phonetic: '/ˈpa-kə-jiŋ/', definition: 'Materials used to wrap goods', definitionVi: 'Bao bì', example: 'Improve packaging design.', order: 86 },
        { word: 'Package', phonetic: '/ˈpa-kij/', definition: 'A wrapped or boxed item', definitionVi: 'Gói hàng', example: 'Package the products carefully.', order: 87 },
        { word: 'Pack', phonetic: '/ˈpak/', definition: 'Put into a container', definitionVi: 'Đóng gói', example: 'Pack the items securely.', order: 88 },
        { word: 'Label', phonetic: '/ˈlā-bəl/', definition: 'A small piece of paper attached', definitionVi: 'Nhãn', example: 'Attach the label.', order: 89 },
        { word: 'Barcode', phonetic: '/ˈbär-ˌkōd/', definition: 'A machine-readable code', definitionVi: 'Mã vạch', example: 'Scan the barcode.', order: 90 },
        { word: 'Serial number', phonetic: '/ˈsir-ē-əl ˈnəm-bər/', definition: 'A unique identifier', definitionVi: 'Số seri', example: 'Record the serial number.', order: 91 },
        { word: 'Model number', phonetic: '/ˈmä-dəl ˈnəm-bər/', definition: 'A number identifying a model', definitionVi: 'Số model', example: 'Check the model number.', order: 92 },
        { word: 'Specification', phonetic: '/ˌspe-sə-fə-ˈkā-shən/', definition: 'A detailed description', definitionVi: 'Thông số kỹ thuật', example: 'Meet all specifications.', order: 93 },
        { word: 'Standard', phonetic: '/ˈstan-dərd/', definition: 'A level of quality', definitionVi: 'Tiêu chuẩn', example: 'Maintain high standards.', order: 94 },
        { word: 'Inspection', phonetic: '/in-ˈspek-shən/', definition: 'Careful examination', definitionVi: 'Kiểm tra', example: 'Pass the inspection.', order: 95 },
        { word: 'Inspect', phonetic: '/in-ˈspekt/', definition: 'Examine carefully', definitionVi: 'Kiểm tra', example: 'Inspect the products.', order: 96 },
        { word: 'Test', phonetic: '/ˈtest/', definition: 'Take measures to check', definitionVi: 'Kiểm tra', example: 'Test the product quality.', order: 97 },
        { word: 'Testing', phonetic: '/ˈtes-tiŋ/', definition: 'The action of testing', definitionVi: 'Kiểm tra', example: 'Complete quality testing.', order: 98 },
        { word: 'Quality control', phonetic: '/ˈkwä-lə-tē kən-ˈtrōl/', definition: 'A system for maintaining standards', definitionVi: 'Kiểm soát chất lượng', example: 'Implement quality control.', order: 99 },
        { word: 'QC', phonetic: '/ˌkyü-ˈsē/', definition: 'Quality Control', definitionVi: 'Kiểm soát chất lượng', example: 'The QC department checks products.', order: 100 },
      ],
      'TOEIC Human Resources': [
        { word: 'Recruitment', phonetic: '/ri-ˈkrüt-mənt/', definition: 'The action of finding new people to join an organization', definitionVi: 'Tuyển dụng', example: 'The recruitment process takes two weeks.', order: 1 },
        { word: 'Candidate', phonetic: '/ˈkan-də-ˌdāt/', definition: 'A person who applies for a job', definitionVi: 'Ứng viên', example: 'Interview the candidate tomorrow.', order: 2 },
        { word: 'Interview', phonetic: '/ˈin-tər-ˌvyü/', definition: 'A meeting to assess a candidate', definitionVi: 'Phỏng vấn', example: 'Schedule a job interview.', order: 3 },
        { word: 'Resume', phonetic: '/ˈrez-ə-ˌmā/', definition: 'A document summarizing work experience', definitionVi: 'Sơ yếu lý lịch', example: 'Submit your resume online.', order: 4 },
        { word: 'Qualification', phonetic: '/ˌkwä-lə-fə-ˈkā-shən/', definition: 'A quality or accomplishment', definitionVi: 'Trình độ, bằng cấp', example: 'Meet the job qualifications.', order: 5 },
        { word: 'Salary', phonetic: '/ˈsa-lə-rē/', definition: 'A fixed regular payment', definitionVi: 'Lương', example: 'Negotiate your salary.', order: 6 },
        { word: 'Benefits', phonetic: '/ˈbe-nə-ˌfits/', definition: 'Advantages or payments provided', definitionVi: 'Phúc lợi', example: 'The job offers good benefits.', order: 7 },
        { word: 'Training', phonetic: '/ˈtrā-niŋ/', definition: 'The action of teaching a skill', definitionVi: 'Đào tạo', example: 'Complete the training program.', order: 8 },
        { word: 'Promotion', phonetic: '/prə-ˈmō-shən/', definition: 'Advancement to a higher position', definitionVi: 'Thăng chức', example: 'She received a promotion.', order: 9 },
        { word: 'Resignation', phonetic: '/ˌrez-ig-ˈnā-shən/', definition: 'The action of giving up a job', definitionVi: 'Từ chức', example: 'Submit your resignation letter.', order: 10 },
        { word: 'HR', phonetic: '/ˌāch-ˈär/', definition: 'Human Resources', definitionVi: 'Nhân sự', example: 'Contact HR for questions.', order: 11 },
        { word: 'Human resources', phonetic: '/ˈhyü-mən ˈrē-ˌsȯrs-əz/', definition: 'The department dealing with personnel', definitionVi: 'Nhân sự', example: 'The human resources department handles hiring.', order: 12 },
        { word: 'Personnel', phonetic: '/ˌpər-sə-ˈnel/', definition: 'People employed in an organization', definitionVi: 'Nhân sự', example: 'The personnel department is helpful.', order: 13 },
        { word: 'Hiring', phonetic: '/ˈhīr-iŋ/', definition: 'The action of employing people', definitionVi: 'Tuyển dụng', example: 'The hiring process is thorough.', order: 14 },
        { word: 'Hire', phonetic: '/ˈhīr/', definition: 'Employ someone', definitionVi: 'Tuyển dụng', example: 'We need to hire more staff.', order: 15 },
        { word: 'Employment', phonetic: '/im-ˈplȯi-mənt/', definition: 'The state of having paid work', definitionVi: 'Việc làm', example: 'Seek employment opportunities.', order: 16 },
        { word: 'Employ', phonetic: '/im-ˈplȯi/', definition: 'Give work to someone', definitionVi: 'Tuyển dụng', example: 'We employ 100 people.', order: 17 },
        { word: 'Job', phonetic: '/ˈjäb/', definition: 'A paid position of employment', definitionVi: 'Công việc', example: 'Apply for the job.', order: 18 },
        { word: 'Position', phonetic: '/pə-ˈzi-shən/', definition: 'A job or role', definitionVi: 'Vị trí', example: 'Fill the open position.', order: 19 },
        { word: 'Opening', phonetic: '/ˈō-pə-niŋ/', definition: 'An available job', definitionVi: 'Vị trí tuyển dụng', example: 'There is an opening in sales.', order: 20 },
        { word: 'Vacancy', phonetic: '/ˈvā-kən-sē/', definition: 'An unoccupied position', definitionVi: 'Vị trí tuyển dụng', example: 'There is a vacancy in marketing.', order: 21 },
        { word: 'Job posting', phonetic: '/ˈjäb ˈpōs-tiŋ/', definition: 'An advertisement for a job', definitionVi: 'Tin tuyển dụng', example: 'Check the job posting.', order: 22 },
        { word: 'Job description', phonetic: '/ˈjäb di-ˈskrip-shən/', definition: 'A document describing a job', definitionVi: 'Mô tả công việc', example: 'Read the job description carefully.', order: 23 },
        { word: 'Job requirements', phonetic: '/ˈjäb ri-ˈkwīr-mənts/', definition: 'Necessary qualifications for a job', definitionVi: 'Yêu cầu công việc', example: 'Meet all job requirements.', order: 24 },
        { word: 'Application', phonetic: '/ˌa-plə-ˈkā-shən/', definition: 'A formal request', definitionVi: 'Đơn xin việc', example: 'Submit your application.', order: 25 },
        { word: 'Apply', phonetic: '/ə-ˈplī/', definition: 'Make a formal request', definitionVi: 'Nộp đơn', example: 'Apply for the position.', order: 26 },
        { word: 'Applicant', phonetic: '/ˈa-plə-kənt/', definition: 'A person who applies', definitionVi: 'Người nộp đơn', example: 'The applicant is qualified.', order: 27 },
        { word: 'Cover letter', phonetic: '/ˈkə-vər ˈle-tər/', definition: 'A letter sent with a resume', definitionVi: 'Thư xin việc', example: 'Write a cover letter.', order: 28 },
        { word: 'CV', phonetic: '/ˌsē-ˈvē/', definition: 'Curriculum Vitae', definitionVi: 'Sơ yếu lý lịch', example: 'Update your CV.', order: 29 },
        { word: 'Curriculum vitae', phonetic: '/kə-ˈri-kyə-ləm ˈvē-ˌtī/', definition: 'A detailed resume', definitionVi: 'Sơ yếu lý lịch', example: 'Submit your curriculum vitae.', order: 30 },
        { word: 'Portfolio', phonetic: '/pȯrt-ˈfō-lē-ˌō/', definition: 'A collection of work samples', definitionVi: 'Hồ sơ năng lực', example: 'Show your portfolio.', order: 31 },
        { word: 'Reference', phonetic: '/ˈre-fərn(t)s/', definition: 'A person who can vouch for someone', definitionVi: 'Người tham khảo', example: 'Provide three references.', order: 32 },
        { word: 'Reference letter', phonetic: '/ˈre-fərn(t)s ˈle-tər/', definition: 'A letter of recommendation', definitionVi: 'Thư giới thiệu', example: 'Get a reference letter.', order: 33 },
        { word: 'Recommendation', phonetic: '/ˌre-kə-ˌmen-ˈdā-shən/', definition: 'A suggestion or endorsement', definitionVi: 'Giới thiệu', example: 'Ask for a recommendation.', order: 34 },
        { word: 'Recommend', phonetic: '/ˌre-kə-ˈmend/', definition: 'Put forward as suitable', definitionVi: 'Giới thiệu', example: 'I recommend this candidate.', order: 35 },
        { word: 'Background', phonetic: '/ˈbak-ˌgrau̇nd/', definition: 'A person\'s experience and education', definitionVi: 'Lý lịch', example: 'Check the candidate\'s background.', order: 36 },
        { word: 'Experience', phonetic: '/ik-ˈspir-ē-ən(t)s/', definition: 'Practical contact with something', definitionVi: 'Kinh nghiệm', example: 'She has 5 years of experience.', order: 37 },
        { word: 'Work experience', phonetic: '/ˈwərk ik-ˈspir-ē-ən(t)s/', definition: 'Experience gained through employment', definitionVi: 'Kinh nghiệm làm việc', example: 'List your work experience.', order: 38 },
        { word: 'Education', phonetic: '/ˌe-jə-ˈkā-shən/', definition: 'The process of receiving instruction', definitionVi: 'Giáo dục', example: 'List your education.', order: 39 },
        { word: 'Degree', phonetic: '/di-ˈgrē/', definition: 'A qualification awarded by a university', definitionVi: 'Bằng cấp', example: 'She has a master\'s degree.', order: 40 },
        { word: 'Diploma', phonetic: '/də-ˈplō-mə/', definition: 'A certificate of achievement', definitionVi: 'Bằng tốt nghiệp', example: 'Earn a diploma.', order: 41 },
        { word: 'Certificate', phonetic: '/sər-ˈti-fə-kət/', definition: 'A document confirming achievement', definitionVi: 'Chứng chỉ', example: 'Obtain a certificate.', order: 42 },
        { word: 'License', phonetic: '/ˈlī-sən(t)s/', definition: 'A permit to do something', definitionVi: 'Giấy phép', example: 'Get a professional license.', order: 43 },
        { word: 'Skill', phonetic: '/ˈskil/', definition: 'The ability to do something well', definitionVi: 'Kỹ năng', example: 'List your skills.', order: 44 },
        { word: 'Ability', phonetic: '/ə-ˈbi-lə-tē/', definition: 'The capacity to do something', definitionVi: 'Khả năng', example: 'Demonstrate your abilities.', order: 45 },
        { word: 'Talent', phonetic: '/ˈta-lənt/', definition: 'Natural aptitude or skill', definitionVi: 'Tài năng', example: 'She has a talent for sales.', order: 46 },
        { word: 'Expertise', phonetic: '/ˌek-ˌspər-ˈtēz/', definition: 'Expert skill or knowledge', definitionVi: 'Chuyên môn', example: 'Demonstrate your expertise.', order: 47 },
        { word: 'Competence', phonetic: '/ˈkäm-pə-tən(t)s/', definition: 'The ability to do something', definitionVi: 'Năng lực', example: 'Prove your competence.', order: 48 },
        { word: 'Competent', phonetic: '/ˈkäm-pə-tənt/', definition: 'Having the necessary ability', definitionVi: 'Có năng lực', example: 'She is competent in her role.', order: 49 },
        { word: 'Proficient', phonetic: '/prə-ˈfi-shənt/', definition: 'Competent or skilled', definitionVi: 'Thành thạo', example: 'Be proficient in English.', order: 50 },
        { word: 'Qualified', phonetic: '/ˈkwä-lə-ˌfīd/', definition: 'Officially recognized', definitionVi: 'Đủ tiêu chuẩn', example: 'You are qualified for the job.', order: 51 },
        { word: 'Unqualified', phonetic: '/ˌən-ˈkwä-lə-ˌfīd/', definition: 'Not having the necessary qualifications', definitionVi: 'Không đủ tiêu chuẩn', example: 'The candidate is unqualified.', order: 52 },
        { word: 'Suitable', phonetic: '/ˈsü-tə-bəl/', definition: 'Appropriate for a purpose', definitionVi: 'Phù hợp', example: 'Find a suitable candidate.', order: 53 },
        { word: 'Fit', phonetic: '/ˈfit/', definition: 'Be of the right size or type', definitionVi: 'Phù hợp', example: 'She is a good fit for the role.', order: 54 },
        { word: 'Match', phonetic: '/ˈmach/', definition: 'Correspond or agree', definitionVi: 'Phù hợp', example: 'The candidate matches the requirements.', order: 55 },
        { word: 'Screening', phonetic: '/ˈskrē-niŋ/', definition: 'The process of evaluating candidates', definitionVi: 'Sàng lọc', example: 'Complete the screening process.', order: 56 },
        { word: 'Screen', phonetic: '/ˈskrēn/', definition: 'Evaluate or check', definitionVi: 'Sàng lọc', example: 'Screen all applicants.', order: 57 },
        { word: 'Selection', phonetic: '/sə-ˈlek-shən/', definition: 'The action of selecting', definitionVi: 'Lựa chọn', example: 'The selection process is fair.', order: 58 },
        { word: 'Select', phonetic: '/sə-ˈlekt/', definition: 'Choose from a number of alternatives', definitionVi: 'Lựa chọn', example: 'Select the best candidate.', order: 59 },
        { word: 'Choose', phonetic: '/ˈchüz/', definition: 'Pick out from a number of alternatives', definitionVi: 'Chọn', example: 'Choose carefully.', order: 60 },
        { word: 'Pick', phonetic: '/ˈpik/', definition: 'Choose from a number of alternatives', definitionVi: 'Chọn', example: 'Pick the right person.', order: 61 },
        { word: 'Hire', phonetic: '/ˈhīr/', definition: 'Employ someone', definitionVi: 'Tuyển dụng', example: 'We decided to hire her.', order: 62 },
        { word: 'Onboarding', phonetic: '/ˈän-ˌbȯr-diŋ/', definition: 'The process of integrating new employees', definitionVi: 'Hội nhập', example: 'Complete the onboarding process.', order: 63 },
        { word: 'Orientation', phonetic: '/ˌȯr-ē-ən-ˈtā-shən/', definition: 'An introduction to a new situation', definitionVi: 'Định hướng', example: 'Attend the orientation session.', order: 64 },
        { word: 'Induction', phonetic: '/in-ˈdək-shən/', definition: 'The action of introducing someone', definitionVi: 'Giới thiệu', example: 'Complete the induction program.', order: 65 },
        { word: 'Probation', phonetic: '/prō-ˈbā-shən/', definition: 'A period of testing', definitionVi: 'Thử việc', example: 'You are on probation for 3 months.', order: 66 },
        { word: 'Probationary period', phonetic: '/prō-ˈbā-shə-ˌner-ē ˈpir-ē-əd/', definition: 'A trial period of employment', definitionVi: 'Thời gian thử việc', example: 'The probationary period is 90 days.', order: 67 },
        { word: 'Trial period', phonetic: '/ˈtrī(-ə)l ˈpir-ē-əd/', definition: 'A period for testing', definitionVi: 'Thời gian thử việc', example: 'Complete the trial period.', order: 68 },
        { word: 'Permanent', phonetic: '/ˈpər-mə-nənt/', definition: 'Lasting indefinitely', definitionVi: 'Vĩnh viễn', example: 'Get a permanent position.', order: 69 },
        { word: 'Temporary', phonetic: '/ˈtem-pə-ˌrer-ē/', definition: 'Lasting for a limited time', definitionVi: 'Tạm thời', example: 'This is a temporary position.', order: 70 },
        { word: 'Full-time', phonetic: '/ˈfu̇l-ˈtīm/', definition: 'Working the full number of hours', definitionVi: 'Toàn thời gian', example: 'Work full-time.', order: 71 },
        { word: 'Part-time', phonetic: '/ˈpärt-ˈtīm/', definition: 'Working fewer than full-time hours', definitionVi: 'Bán thời gian', example: 'Work part-time.', order: 72 },
        { word: 'Contract', phonetic: '/ˈkän-ˌtrakt/', definition: 'A written agreement', definitionVi: 'Hợp đồng', example: 'Sign the employment contract.', order: 73 },
        { word: 'Contractual', phonetic: '/kən-ˈtrak-chə-wəl/', definition: 'Relating to a contract', definitionVi: 'Theo hợp đồng', example: 'Fulfill contractual obligations.', order: 74 },
        { word: 'Agreement', phonetic: '/ə-ˈgrē-mənt/', definition: 'A negotiated arrangement', definitionVi: 'Thỏa thuận', example: 'Reach an agreement.', order: 75 },
        { word: 'Terms', phonetic: '/ˈtərmz/', definition: 'Conditions of an agreement', definitionVi: 'Điều khoản', example: 'Review the terms of employment.', order: 76 },
        { word: 'Conditions', phonetic: '/kən-ˈdi-shənz/', definition: 'Terms of an agreement', definitionVi: 'Điều kiện', example: 'Accept the conditions.', order: 77 },
        { word: 'Wage', phonetic: '/ˈwāj/', definition: 'A fixed regular payment', definitionVi: 'Tiền lương', example: 'The wage is competitive.', order: 78 },
        { word: 'Pay', phonetic: '/ˈpā/', definition: 'Money paid for work', definitionVi: 'Lương', example: 'Receive your pay monthly.', order: 79 },
        { word: 'Payment', phonetic: '/ˈpā-mənt/', definition: 'The action of paying', definitionVi: 'Thanh toán', example: 'Payment is made monthly.', order: 80 },
        { word: 'Compensation', phonetic: '/ˌkäm-pən-ˈsā-shən/', definition: 'Something given to compensate', definitionVi: 'Bồi thường', example: 'Negotiate compensation.', order: 81 },
        { word: 'Remuneration', phonetic: '/ri-ˌmyü-nə-ˈrā-shən/', definition: 'Money paid for work', definitionVi: 'Thù lao', example: 'The remuneration is attractive.', order: 82 },
        { word: 'Income', phonetic: '/ˈin-ˌkəm/', definition: 'Money received regularly', definitionVi: 'Thu nhập', example: 'Report your income.', order: 83 },
        { word: 'Earnings', phonetic: '/ˈər-niŋz/', definition: 'Money obtained in return for labor', definitionVi: 'Thu nhập', example: 'Calculate your earnings.', order: 84 },
        { word: 'Bonus', phonetic: '/ˈbō-nəs/', definition: 'A sum of money added to wages', definitionVi: 'Tiền thưởng', example: 'Receive a year-end bonus.', order: 85 },
        { word: 'Commission', phonetic: '/kə-ˈmi-shən/', definition: 'A fee paid to an agent', definitionVi: 'Hoa hồng', example: 'Earn commission on sales.', order: 86 },
        { word: 'Incentive', phonetic: '/in-ˈsen-tiv/', definition: 'A thing that motivates', definitionVi: 'Khuyến khích', example: 'Offer performance incentives.', order: 87 },
        { word: 'Allowance', phonetic: '/ə-ˈlau̇-ən(t)s/', definition: 'A sum of money paid regularly', definitionVi: 'Phụ cấp', example: 'Receive a travel allowance.', order: 88 },
        { word: 'Stipend', phonetic: '/ˈstī-pənd/', definition: 'A fixed regular sum paid', definitionVi: 'Trợ cấp', example: 'Receive a monthly stipend.', order: 89 },
        { word: 'Pension', phonetic: '/ˈpen(t)-shən/', definition: 'A regular payment after retirement', definitionVi: 'Lương hưu', example: 'Plan for your pension.', order: 90 },
        { word: 'Retirement', phonetic: '/ri-ˈtīr-mənt/', definition: 'The action of leaving employment', definitionVi: 'Nghỉ hưu', example: 'Plan for retirement.', order: 91 },
        { word: 'Retire', phonetic: '/ri-ˈtīr/', definition: 'Leave employment permanently', definitionVi: 'Nghỉ hưu', example: 'He will retire next year.', order: 92 },
        { word: 'Retired', phonetic: '/ri-ˈtīrd/', definition: 'Having left employment', definitionVi: 'Đã nghỉ hưu', example: 'She is retired.', order: 93 },
        { word: 'Dismissal', phonetic: '/dis-ˈmi-səl/', definition: 'The action of dismissing', definitionVi: 'Sa thải', example: 'Face dismissal for misconduct.', order: 94 },
        { word: 'Dismiss', phonetic: '/dis-ˈmis/', definition: 'Remove from employment', definitionVi: 'Sa thải', example: 'The company may dismiss employees.', order: 95 },
        { word: 'Termination', phonetic: '/ˌtər-mə-ˈnā-shən/', definition: 'The action of ending employment', definitionVi: 'Chấm dứt', example: 'Notice of termination.', order: 96 },
        { word: 'Terminate', phonetic: '/ˈtər-mə-ˌnāt/', definition: 'End employment', definitionVi: 'Chấm dứt', example: 'Terminate the contract.', order: 97 },
        { word: 'Layoff', phonetic: '/ˈlā-ˌȯf/', definition: 'A dismissal of employees', definitionVi: 'Sa thải', example: 'Face a layoff due to downsizing.', order: 98 },
        { word: 'Lay off', phonetic: '/ˈlā ˈȯf/', definition: 'Dismiss employees', definitionVi: 'Sa thải', example: 'The company had to lay off workers.', order: 99 },
        { word: 'Redundancy', phonetic: '/ri-ˈdən-dən(t)-sē/', definition: 'The state of being no longer needed', definitionVi: 'Dư thừa', example: 'Face redundancy due to restructuring.', order: 100 },
      ],
      // IELTS Lessons - Each lesson has 100 words
      'IELTS Academic Vocabulary': [
        { word: 'Analyze', phonetic: '/ˈa-nə-ˌlīz/', definition: 'Examine in detail', definitionVi: 'Phân tích', example: 'We need to analyze the data carefully.', order: 1 },
        { word: 'Assess', phonetic: '/ə-ˈses/', definition: 'Evaluate or estimate', definitionVi: 'Đánh giá', example: 'Assess the impact of the policy.', order: 2 },
        { word: 'Assume', phonetic: '/ə-ˈsüm/', definition: 'Take for granted', definitionVi: 'Giả định', example: 'We assume the data is accurate.', order: 3 },
        { word: 'Authority', phonetic: '/ə-ˈthȯr-ə-tē/', definition: 'Power to give orders', definitionVi: 'Thẩm quyền', example: 'The authority approved the plan.', order: 4 },
        { word: 'Available', phonetic: '/ə-ˈvā-lə-bəl/', definition: 'Able to be used', definitionVi: 'Có sẵn', example: 'The information is available online.', order: 5 },
        { word: 'Benefit', phonetic: '/ˈbe-nə-ˌfit/', definition: 'Advantage or profit', definitionVi: 'Lợi ích', example: 'This offers many benefits.', order: 6 },
        { word: 'Concept', phonetic: '/ˈkän-ˌsept/', definition: 'An abstract idea', definitionVi: 'Khái niệm', example: 'The concept is complex.', order: 7 },
        { word: 'Consist', phonetic: '/kən-ˈsist/', definition: 'Be composed of', definitionVi: 'Bao gồm', example: 'The team consists of five members.', order: 8 },
        { word: 'Constitute', phonetic: '/ˈkän(t)-stə-ˌtüt/', definition: 'Be a part of', definitionVi: 'Cấu thành', example: 'These factors constitute the problem.', order: 9 },
        { word: 'Context', phonetic: '/ˈkän-ˌtekst/', definition: 'Circumstances surrounding something', definitionVi: 'Bối cảnh', example: 'Consider the historical context.', order: 10 },
        { word: 'Contract', phonetic: '/ˈkän-ˌtrakt/', definition: 'A written agreement', definitionVi: 'Hợp đồng', example: 'Sign the contract today.', order: 11 },
        { word: 'Create', phonetic: '/krē-ˈāt/', definition: 'Bring into existence', definitionVi: 'Tạo ra', example: 'Create a new account.', order: 12 },
        { word: 'Data', phonetic: '/ˈdā-tə/', definition: 'Facts and statistics', definitionVi: 'Dữ liệu', example: 'We need more data.', order: 13 },
        { word: 'Define', phonetic: '/di-ˈfīn/', definition: 'State the meaning of', definitionVi: 'Định nghĩa', example: 'Define the key terms.', order: 14 },
        { word: 'Derive', phonetic: '/di-ˈrīv/', definition: 'Obtain from a source', definitionVi: 'Bắt nguồn', example: 'Derive conclusions from evidence.', order: 15 },
        { word: 'Distribution', phonetic: '/ˌdis-trə-ˈbyü-shən/', definition: 'The way something is shared', definitionVi: 'Phân phối', example: 'Study the distribution of wealth.', order: 16 },
        { word: 'Economic', phonetic: '/ˌe-kə-ˈnä-mik/', definition: 'Relating to economics', definitionVi: 'Kinh tế', example: 'Economic growth is slow.', order: 17 },
        { word: 'Environment', phonetic: '/in-ˈvī-rən-mənt/', definition: 'Surroundings or conditions', definitionVi: 'Môi trường', example: 'Protect the environment.', order: 18 },
        { word: 'Establish', phonetic: '/i-ˈsta-blish/', definition: 'Set up or create', definitionVi: 'Thiết lập', example: 'Establish a new company.', order: 19 },
        { word: 'Estimate', phonetic: '/ˈe-stə-ˌmāt/', definition: 'Roughly calculate', definitionVi: 'Ước tính', example: 'Estimate the cost.', order: 20 },
        { word: 'Evidence', phonetic: '/ˈe-və-dən(t)s/', definition: 'Information indicating truth', definitionVi: 'Bằng chứng', example: 'There is strong evidence.', order: 21 },
        { word: 'Export', phonetic: '/ˈek-ˌspȯrt/', definition: 'Send goods abroad', definitionVi: 'Xuất khẩu', example: 'Export products to Asia.', order: 22 },
        { word: 'Factor', phonetic: '/ˈfak-tər/', definition: 'A circumstance or influence', definitionVi: 'Yếu tố', example: 'Consider all factors.', order: 23 },
        { word: 'Financial', phonetic: '/fə-ˈnan(t)-shəl/', definition: 'Relating to finance', definitionVi: 'Tài chính', example: 'Financial planning is important.', order: 24 },
        { word: 'Formula', phonetic: '/ˈfȯr-myə-lə/', definition: 'A mathematical relationship', definitionVi: 'Công thức', example: 'Use the correct formula.', order: 25 },
        { word: 'Function', phonetic: '/ˈfəŋ(k)-shən/', definition: 'Purpose or role', definitionVi: 'Chức năng', example: 'The function of this device.', order: 26 },
        { word: 'Identify', phonetic: '/ī-ˈden-tə-ˌfī/', definition: 'Recognize or establish', definitionVi: 'Xác định', example: 'Identify the problem.', order: 27 },
        { word: 'Income', phonetic: '/ˈin-ˌkəm/', definition: 'Money received', definitionVi: 'Thu nhập', example: 'Report your income.', order: 28 },
        { word: 'Indicate', phonetic: '/ˈin-də-ˌkāt/', definition: 'Point out or show', definitionVi: 'Chỉ ra', example: 'The data indicates growth.', order: 29 },
        { word: 'Individual', phonetic: '/ˌin-də-ˈvi-jə-wəl/', definition: 'A single person', definitionVi: 'Cá nhân', example: 'Each individual is unique.', order: 30 },
        { word: 'Interpret', phonetic: '/in-ˈtər-prət/', definition: 'Explain the meaning', definitionVi: 'Giải thích', example: 'Interpret the results.', order: 31 },
        { word: 'Involve', phonetic: '/in-ˈvälv/', definition: 'Include as a part', definitionVi: 'Bao gồm', example: 'This involves many steps.', order: 32 },
        { word: 'Issue', phonetic: '/ˈi-shü/', definition: 'An important topic', definitionVi: 'Vấn đề', example: 'Discuss the issue.', order: 33 },
        { word: 'Labor', phonetic: '/ˈlā-bər/', definition: 'Work or effort', definitionVi: 'Lao động', example: 'Labor costs are rising.', order: 34 },
        { word: 'Legal', phonetic: '/ˈlē-gəl/', definition: 'Relating to law', definitionVi: 'Pháp lý', example: 'Seek legal advice.', order: 35 },
        { word: 'Legislate', phonetic: '/ˈle-jə-ˌslāt/', definition: 'Make laws', definitionVi: 'Lập pháp', example: 'Parliament will legislate.', order: 36 },
        { word: 'Major', phonetic: '/ˈmā-jər/', definition: 'Important or significant', definitionVi: 'Chính', example: 'A major problem.', order: 37 },
        { word: 'Method', phonetic: '/ˈme-thəd/', definition: 'A way of doing something', definitionVi: 'Phương pháp', example: 'Use a different method.', order: 38 },
        { word: 'Occur', phonetic: '/ə-ˈkər/', definition: 'Happen or take place', definitionVi: 'Xảy ra', example: 'When did this occur?', order: 39 },
        { word: 'Percent', phonetic: '/pər-ˈsent/', definition: 'One part in a hundred', definitionVi: 'Phần trăm', example: 'Fifty percent of students.', order: 40 },
        { word: 'Period', phonetic: '/ˈpir-ē-əd/', definition: 'A length of time', definitionVi: 'Thời kỳ', example: 'Over a long period.', order: 41 },
        { word: 'Policy', phonetic: '/ˈpä-lə-sē/', definition: 'A course of action', definitionVi: 'Chính sách', example: 'Government policy changed.', order: 42 },
        { word: 'Principle', phonetic: '/ˈprin(t)-sə-pəl/', definition: 'A fundamental truth', definitionVi: 'Nguyên tắc', example: 'Follow the principles.', order: 43 },
        { word: 'Procedure', phonetic: '/prə-ˈsē-jər/', definition: 'A series of steps', definitionVi: 'Quy trình', example: 'Follow the procedure.', order: 44 },
        { word: 'Process', phonetic: '/ˈprä-ˌses/', definition: 'A series of actions', definitionVi: 'Quá trình', example: 'The process is complex.', order: 45 },
        { word: 'Require', phonetic: '/ri-ˈkwīr/', definition: 'Need or demand', definitionVi: 'Yêu cầu', example: 'This requires attention.', order: 46 },
        { word: 'Research', phonetic: '/ri-ˈsərch/', definition: 'Systematic investigation', definitionVi: 'Nghiên cứu', example: 'Conduct research.', order: 47 },
        { word: 'Respond', phonetic: '/ri-ˈspänd/', definition: 'React or reply', definitionVi: 'Phản hồi', example: 'Respond to the question.', order: 48 },
        { word: 'Role', phonetic: '/ˈrōl/', definition: 'Function or position', definitionVi: 'Vai trò', example: 'Play an important role.', order: 49 },
        { word: 'Section', phonetic: '/ˈsek-shən/', definition: 'A distinct part', definitionVi: 'Phần', example: 'Read this section.', order: 50 },
        { word: 'Sector', phonetic: '/ˈsek-tər/', definition: 'A part of an economy', definitionVi: 'Lĩnh vực', example: 'The private sector.', order: 51 },
        { word: 'Significant', phonetic: '/sig-ˈni-fə-kənt/', definition: 'Important or notable', definitionVi: 'Đáng kể', example: 'A significant change.', order: 52 },
        { word: 'Similar', phonetic: '/ˈsi-mə-lər/', definition: 'Alike or comparable', definitionVi: 'Tương tự', example: 'Similar results.', order: 53 },
        { word: 'Source', phonetic: '/ˈsȯrs/', definition: 'Origin or beginning', definitionVi: 'Nguồn', example: 'Check the source.', order: 54 },
        { word: 'Specific', phonetic: '/spə-ˈsi-fik/', definition: 'Particular or precise', definitionVi: 'Cụ thể', example: 'Be more specific.', order: 55 },
        { word: 'Structure', phonetic: '/ˈstrək-chər/', definition: 'Arrangement or organization', definitionVi: 'Cấu trúc', example: 'The structure is clear.', order: 56 },
        { word: 'Theory', phonetic: '/ˈthir-ē/', definition: 'A system of ideas', definitionVi: 'Lý thuyết', example: 'Test the theory.', order: 57 },
        { word: 'Vary', phonetic: '/ˈver-ē/', definition: 'Differ or change', definitionVi: 'Thay đổi', example: 'Prices vary by region.', order: 58 },
        { word: 'Achieve', phonetic: '/ə-ˈchēv/', definition: 'Successfully complete', definitionVi: 'Đạt được', example: 'Achieve your goals.', order: 59 },
        { word: 'Acquire', phonetic: '/ə-ˈkwīr/', definition: 'Obtain or gain', definitionVi: 'Thu được', example: 'Acquire new skills.', order: 60 },
        { word: 'Administrate', phonetic: '/əd-ˈmi-nə-ˌstrāt/', definition: 'Manage or organize', definitionVi: 'Quản lý', example: 'Administrate the program.', order: 61 },
        { word: 'Affect', phonetic: '/ə-ˈfekt/', definition: 'Influence or impact', definitionVi: 'Ảnh hưởng', example: 'This affects everyone.', order: 62 },
        { word: 'Appropriate', phonetic: '/ə-ˈprō-prē-ət/', definition: 'Suitable or fitting', definitionVi: 'Phù hợp', example: 'Choose appropriate words.', order: 63 },
        { word: 'Aspect', phonetic: '/ˈa-ˌspekt/', definition: 'A particular part', definitionVi: 'Khía cạnh', example: 'Consider every aspect.', order: 64 },
        { word: 'Assist', phonetic: '/ə-ˈsist/', definition: 'Help or support', definitionVi: 'Hỗ trợ', example: 'Assist with the project.', order: 65 },
        { word: 'Category', phonetic: '/ˈka-tə-ˌgȯr-ē/', definition: 'A class or division', definitionVi: 'Danh mục', example: 'Choose a category.', order: 66 },
        { word: 'Chapter', phonetic: '/ˈchap-tər/', definition: 'A section of a book', definitionVi: 'Chương', example: 'Read chapter three.', order: 67 },
        { word: 'Commission', phonetic: '/kə-ˈmi-shən/', definition: 'A group with authority', definitionVi: 'Ủy ban', example: 'The commission met today.', order: 68 },
        { word: 'Community', phonetic: '/kə-ˈmyü-nə-tē/', definition: 'A group of people', definitionVi: 'Cộng đồng', example: 'Serve the community.', order: 69 },
        { word: 'Complex', phonetic: '/ˈkäm-ˌpleks/', definition: 'Complicated or intricate', definitionVi: 'Phức tạp', example: 'A complex problem.', order: 70 },
        { word: 'Computer', phonetic: '/kəm-ˈpyü-tər/', definition: 'An electronic device', definitionVi: 'Máy tính', example: 'Use the computer.', order: 71 },
        { word: 'Conclude', phonetic: '/kən-ˈklüd/', definition: 'End or finish', definitionVi: 'Kết luận', example: 'Conclude the meeting.', order: 72 },
        { word: 'Conduct', phonetic: '/kən-ˈdəkt/', definition: 'Carry out or organize', definitionVi: 'Tiến hành', example: 'Conduct a survey.', order: 73 },
        { word: 'Consequence', phonetic: '/ˈkän(t)-sə-ˌkwen(t)s/', definition: 'A result or effect', definitionVi: 'Hậu quả', example: 'Face the consequences.', order: 74 },
        { word: 'Construct', phonetic: '/kən-ˈstrəkt/', definition: 'Build or create', definitionVi: 'Xây dựng', example: 'Construct a building.', order: 75 },
        { word: 'Consume', phonetic: '/kən-ˈsüm/', definition: 'Use up or eat', definitionVi: 'Tiêu thụ', example: 'Consume resources.', order: 76 },
        { word: 'Credit', phonetic: '/ˈkre-dit/', definition: 'Recognition or acknowledgment', definitionVi: 'Tín dụng', example: 'Give credit where due.', order: 77 },
        { word: 'Culture', phonetic: '/ˈkəl-chər/', definition: 'Customs and beliefs', definitionVi: 'Văn hóa', example: 'Respect different cultures.', order: 78 },
        { word: 'Design', phonetic: '/di-ˈzīn/', definition: 'Plan or create', definitionVi: 'Thiết kế', example: 'Design a website.', order: 79 },
        { word: 'Distinct', phonetic: '/di-ˈstiŋ(k)t/', definition: 'Clearly different', definitionVi: 'Khác biệt', example: 'Distinct characteristics.', order: 80 },
        { word: 'Element', phonetic: '/ˈe-lə-mənt/', definition: 'A component part', definitionVi: 'Yếu tố', example: 'An essential element.', order: 81 },
        { word: 'Equate', phonetic: '/i-ˈkwāt/', definition: 'Consider equal', definitionVi: 'Đồng nhất', example: 'Don\'t equate wealth with happiness.', order: 82 },
        { word: 'Evaluate', phonetic: '/i-ˈval-yə-ˌwāt/', definition: 'Assess or judge', definitionVi: 'Đánh giá', example: 'Evaluate the performance.', order: 83 },
        { word: 'Feature', phonetic: '/ˈfē-chər/', definition: 'A distinctive attribute', definitionVi: 'Tính năng', example: 'A key feature.', order: 84 },
        { word: 'Final', phonetic: '/ˈfī-nəl/', definition: 'Last or ultimate', definitionVi: 'Cuối cùng', example: 'The final decision.', order: 85 },
        { word: 'Focus', phonetic: '/ˈfō-kəs/', definition: 'Center of attention', definitionVi: 'Tập trung', example: 'Focus on the main issue.', order: 86 },
        { word: 'Impact', phonetic: '/ˈim-ˌpakt/', definition: 'A strong effect', definitionVi: 'Tác động', example: 'The impact was significant.', order: 87 },
        { word: 'Injury', phonetic: '/ˈin-jə-rē/', definition: 'Harm or damage', definitionVi: 'Thương tích', example: 'Suffer an injury.', order: 88 },
        { word: 'Institute', phonetic: '/ˈin(t)-stə-ˌtüt/', definition: 'An organization', definitionVi: 'Viện', example: 'A research institute.', order: 89 },
        { word: 'Invest', phonetic: '/in-ˈvest/', definition: 'Put money into', definitionVi: 'Đầu tư', example: 'Invest in education.', order: 90 },
        { word: 'Item', phonetic: '/ˈī-təm/', definition: 'An individual thing', definitionVi: 'Mục', example: 'Each item is important.', order: 91 },
        { word: 'Journal', phonetic: '/ˈjər-nəl/', definition: 'A periodical publication', definitionVi: 'Tạp chí', example: 'Read the journal.', order: 92 },
        { word: 'Maintain', phonetic: '/mān-ˈtān/', definition: 'Keep in existence', definitionVi: 'Duy trì', example: 'Maintain high standards.', order: 93 },
        { word: 'Normal', phonetic: '/ˈnȯr-məl/', definition: 'Usual or standard', definitionVi: 'Bình thường', example: 'Under normal circumstances.', order: 94 },
        { word: 'Obtain', phonetic: '/əb-ˈtān/', definition: 'Get or acquire', definitionVi: 'Đạt được', example: 'Obtain permission.', order: 95 },
        { word: 'Participate', phonetic: '/pär-ˈti-sə-ˌpāt/', definition: 'Take part in', definitionVi: 'Tham gia', example: 'Participate in the event.', order: 96 },
        { word: 'Perceive', phonetic: '/pər-ˈsēv/', definition: 'Become aware of', definitionVi: 'Nhận thức', example: 'Perceive the difference.', order: 97 },
        { word: 'Positive', phonetic: '/ˈpä-zə-tiv/', definition: 'Favorable or good', definitionVi: 'Tích cực', example: 'A positive attitude.', order: 98 },
        { word: 'Potential', phonetic: '/pə-ˈten(t)-shəl/', definition: 'Possible or capable', definitionVi: 'Tiềm năng', example: 'Great potential.', order: 99 },
        { word: 'Previous', phonetic: '/ˈprē-vē-əs/', definition: 'Coming before', definitionVi: 'Trước đó', example: 'The previous chapter.', order: 100 },
      ],
      'IELTS Writing & Speaking': [
        { word: 'Accomplish', phonetic: '/ə-ˈkäm-plish/', definition: 'Achieve or complete successfully', definitionVi: 'Hoàn thành', example: 'Accomplish your goals.', order: 1 },
        { word: 'Accurate', phonetic: '/ˈa-kyə-rət/', definition: 'Correct or precise', definitionVi: 'Chính xác', example: 'Accurate information.', order: 2 },
        { word: 'Adequate', phonetic: '/ˈa-di-kwət/', definition: 'Satisfactory or acceptable', definitionVi: 'Đầy đủ', example: 'Adequate resources.', order: 3 },
        { word: 'Advocate', phonetic: '/ˈad-və-ˌkāt/', definition: 'Publicly recommend', definitionVi: 'Ủng hộ', example: 'Advocate for change.', order: 4 },
        { word: 'Ample', phonetic: '/ˈam-pəl/', definition: 'Plenty or abundant', definitionVi: 'Dồi dào', example: 'Ample evidence.', order: 5 },
        { word: 'Analyze', phonetic: '/ˈa-nə-ˌlīz/', definition: 'Examine in detail', definitionVi: 'Phân tích', example: 'Analyze the data.', order: 6 },
        { word: 'Apparent', phonetic: '/ə-ˈper-ənt/', definition: 'Clearly visible or obvious', definitionVi: 'Rõ ràng', example: 'The apparent reason.', order: 7 },
        { word: 'Appreciate', phonetic: '/ə-ˈprē-shē-ˌāt/', definition: 'Recognize the value', definitionVi: 'Đánh giá cao', example: 'Appreciate your help.', order: 8 },
        { word: 'Approach', phonetic: '/ə-ˈprōch/', definition: 'A way of dealing with', definitionVi: 'Cách tiếp cận', example: 'A new approach.', order: 9 },
        { word: 'Arbitrary', phonetic: '/ˈär-bə-ˌtrer-ē/', definition: 'Based on random choice', definitionVi: 'Tùy ý', example: 'An arbitrary decision.', order: 10 },
        { word: 'Aspect', phonetic: '/ˈa-ˌspekt/', definition: 'A particular part', definitionVi: 'Khía cạnh', example: 'Every aspect matters.', order: 11 },
        { word: 'Assess', phonetic: '/ə-ˈses/', definition: 'Evaluate or estimate', definitionVi: 'Đánh giá', example: 'Assess the situation.', order: 12 },
        { word: 'Associate', phonetic: '/ə-ˈsō-shē-ˌāt/', definition: 'Connect in mind', definitionVi: 'Liên kết', example: 'Associate with success.', order: 13 },
        { word: 'Assumption', phonetic: '/ə-ˈsəm(p)-shən/', definition: 'A thing taken for granted', definitionVi: 'Giả định', example: 'Challenge assumptions.', order: 14 },
        { word: 'Attain', phonetic: '/ə-ˈtān/', definition: 'Achieve or reach', definitionVi: 'Đạt được', example: 'Attain your objectives.', order: 15 },
        { word: 'Attitude', phonetic: '/ˈa-tə-ˌtüd/', definition: 'A way of thinking', definitionVi: 'Thái độ', example: 'A positive attitude.', order: 16 },
        { word: 'Attribute', phonetic: '/ˈa-trə-ˌbyüt/', definition: 'A quality or feature', definitionVi: 'Thuộc tính', example: 'A key attribute.', order: 17 },
        { word: 'Aware', phonetic: '/ə-ˈwer/', definition: 'Having knowledge', definitionVi: 'Nhận thức', example: 'Be aware of risks.', order: 18 },
        { word: 'Benefit', phonetic: '/ˈbe-nə-ˌfit/', definition: 'Advantage or profit', definitionVi: 'Lợi ích', example: 'Many benefits.', order: 19 },
        { word: 'Capable', phonetic: '/ˈkā-pə-bəl/', definition: 'Having ability', definitionVi: 'Có khả năng', example: 'Capable of success.', order: 20 },
        { word: 'Capacity', phonetic: '/kə-ˈpa-sə-tē/', definition: 'Ability or power', definitionVi: 'Năng lực', example: 'Full capacity.', order: 21 },
        { word: 'Category', phonetic: '/ˈka-tə-ˌgȯr-ē/', definition: 'A class or division', definitionVi: 'Danh mục', example: 'Choose a category.', order: 22 },
        { word: 'Cease', phonetic: '/ˈsēs/', definition: 'Come to an end', definitionVi: 'Chấm dứt', example: 'Cease operations.', order: 23 },
        { word: 'Challenge', phonetic: '/ˈcha-lənj/', definition: 'A difficult task', definitionVi: 'Thách thức', example: 'Face challenges.', order: 24 },
        { word: 'Circumstance', phonetic: '/ˈsər-kəm-ˌstan(t)s/', definition: 'A fact or condition', definitionVi: 'Hoàn cảnh', example: 'Under the circumstances.', order: 25 },
        { word: 'Clarify', phonetic: '/ˈkler-ə-ˌfī/', definition: 'Make clear', definitionVi: 'Làm rõ', example: 'Clarify the issue.', order: 26 },
        { word: 'Coherent', phonetic: '/kō-ˈhir-ənt/', definition: 'Logical and consistent', definitionVi: 'Mạch lạc', example: 'A coherent argument.', order: 27 },
        { word: 'Coincide', phonetic: '/ˌkō-in-ˈsīd/', definition: 'Occur at the same time', definitionVi: 'Trùng hợp', example: 'Events coincide.', order: 28 },
        { word: 'Commence', phonetic: '/kə-ˈmen(t)s/', definition: 'Begin or start', definitionVi: 'Bắt đầu', example: 'Commence the meeting.', order: 29 },
        { word: 'Comment', phonetic: '/ˈkä-ˌment/', definition: 'A remark or observation', definitionVi: 'Bình luận', example: 'Make a comment.', order: 30 },
        { word: 'Commission', phonetic: '/kə-ˈmi-shən/', definition: 'A group with authority', definitionVi: 'Ủy ban', example: 'The commission met.', order: 31 },
        { word: 'Commit', phonetic: '/kə-ˈmit/', definition: 'Pledge or bind', definitionVi: 'Cam kết', example: 'Commit to excellence.', order: 32 },
        { word: 'Community', phonetic: '/kə-ˈmyü-nə-tē/', definition: 'A group of people', definitionVi: 'Cộng đồng', example: 'Serve the community.', order: 33 },
        { word: 'Compensate', phonetic: '/ˈkäm-pən-ˌsāt/', definition: 'Make up for', definitionVi: 'Bù đắp', example: 'Compensate for losses.', order: 34 },
        { word: 'Complex', phonetic: '/ˈkäm-ˌpleks/', definition: 'Complicated', definitionVi: 'Phức tạp', example: 'A complex issue.', order: 35 },
        { word: 'Component', phonetic: '/kəm-ˈpō-nənt/', definition: 'A part or element', definitionVi: 'Thành phần', example: 'A key component.', order: 36 },
        { word: 'Comprehensive', phonetic: '/ˌkäm-pri-ˈhen(t)-siv/', definition: 'Complete or thorough', definitionVi: 'Toàn diện', example: 'A comprehensive study.', order: 37 },
        { word: 'Comprise', phonetic: '/kəm-ˈprīz/', definition: 'Consist of', definitionVi: 'Bao gồm', example: 'Comprise five parts.', order: 38 },
        { word: 'Concentrate', phonetic: '/ˈkän(t)-sən-ˌtrāt/', definition: 'Focus attention', definitionVi: 'Tập trung', example: 'Concentrate on work.', order: 39 },
        { word: 'Concept', phonetic: '/ˈkän-ˌsept/', definition: 'An abstract idea', definitionVi: 'Khái niệm', example: 'The main concept.', order: 40 },
        { word: 'Conclude', phonetic: '/kən-ˈklüd/', definition: 'End or finish', definitionVi: 'Kết luận', example: 'Conclude the discussion.', order: 41 },
        { word: 'Concurrent', phonetic: '/kən-ˈkər-ənt/', definition: 'Existing at the same time', definitionVi: 'Đồng thời', example: 'Concurrent events.', order: 42 },
        { word: 'Conduct', phonetic: '/kən-ˈdəkt/', definition: 'Carry out', definitionVi: 'Tiến hành', example: 'Conduct research.', order: 43 },
        { word: 'Confer', phonetic: '/kən-ˈfər/', definition: 'Grant or bestow', definitionVi: 'Trao tặng', example: 'Confer a degree.', order: 44 },
        { word: 'Confine', phonetic: '/kən-ˈfīn/', definition: 'Restrict or limit', definitionVi: 'Giới hạn', example: 'Confine to essentials.', order: 45 },
        { word: 'Confirm', phonetic: '/kən-ˈfərm/', definition: 'Establish truth', definitionVi: 'Xác nhận', example: 'Confirm the appointment.', order: 46 },
        { word: 'Conflict', phonetic: '/ˈkän-ˌflikt/', definition: 'A disagreement', definitionVi: 'Xung đột', example: 'Resolve the conflict.', order: 47 },
        { word: 'Conform', phonetic: '/kən-ˈfȯrm/', definition: 'Comply with rules', definitionVi: 'Tuân theo', example: 'Conform to standards.', order: 48 },
        { word: 'Consent', phonetic: '/kən-ˈsent/', definition: 'Permission or agreement', definitionVi: 'Đồng ý', example: 'Give consent.', order: 49 },
        { word: 'Consequence', phonetic: '/ˈkän(t)-sə-ˌkwen(t)s/', definition: 'A result or effect', definitionVi: 'Hậu quả', example: 'Face consequences.', order: 50 },
        { word: 'Considerable', phonetic: '/kən-ˈsi-dər-ə-bəl/', definition: 'Large or significant', definitionVi: 'Đáng kể', example: 'Considerable effort.', order: 51 },
        { word: 'Consist', phonetic: '/kən-ˈsist/', definition: 'Be composed of', definitionVi: 'Bao gồm', example: 'Consist of three parts.', order: 52 },
        { word: 'Constant', phonetic: '/ˈkän(t)-stənt/', definition: 'Continuous or unchanging', definitionVi: 'Liên tục', example: 'Constant improvement.', order: 53 },
        { word: 'Constitute', phonetic: '/ˈkän(t)-stə-ˌtüt/', definition: 'Be a part of', definitionVi: 'Cấu thành', example: 'Constitute a majority.', order: 54 },
        { word: 'Constrain', phonetic: '/kən-ˈstrān/', definition: 'Restrict or limit', definitionVi: 'Hạn chế', example: 'Constrain spending.', order: 55 },
        { word: 'Construct', phonetic: '/kən-ˈstrəkt/', definition: 'Build or create', definitionVi: 'Xây dựng', example: 'Construct an argument.', order: 56 },
        { word: 'Consult', phonetic: '/kən-ˈsəlt/', definition: 'Seek advice', definitionVi: 'Tham khảo', example: 'Consult an expert.', order: 57 },
        { word: 'Consume', phonetic: '/kən-ˈsüm/', definition: 'Use up', definitionVi: 'Tiêu thụ', example: 'Consume resources.', order: 58 },
        { word: 'Contact', phonetic: '/ˈkän-ˌtakt/', definition: 'Communication or touch', definitionVi: 'Liên hệ', example: 'Make contact.', order: 59 },
        { word: 'Contain', phonetic: '/kən-ˈtān/', definition: 'Have within', definitionVi: 'Chứa đựng', example: 'Contain information.', order: 60 },
        { word: 'Contemporary', phonetic: '/kən-ˈtem-pə-ˌrer-ē/', definition: 'Modern or current', definitionVi: 'Đương đại', example: 'Contemporary art.', order: 61 },
        { word: 'Context', phonetic: '/ˈkän-ˌtekst/', definition: 'Circumstances', definitionVi: 'Bối cảnh', example: 'In this context.', order: 62 },
        { word: 'Contract', phonetic: '/ˈkän-ˌtrakt/', definition: 'A written agreement', definitionVi: 'Hợp đồng', example: 'Sign a contract.', order: 63 },
        { word: 'Contradict', phonetic: '/ˌkän-trə-ˈdikt/', definition: 'Assert the opposite', definitionVi: 'Mâu thuẫn', example: 'Contradict the claim.', order: 64 },
        { word: 'Contrary', phonetic: '/ˈkän-ˌtrer-ē/', definition: 'Opposite in nature', definitionVi: 'Trái ngược', example: 'On the contrary.', order: 65 },
        { word: 'Contrast', phonetic: '/ˈkän-ˌtrast/', definition: 'Difference', definitionVi: 'Tương phản', example: 'In contrast.', order: 66 },
        { word: 'Contribute', phonetic: '/kən-ˈtri-byüt/', definition: 'Give or add', definitionVi: 'Đóng góp', example: 'Contribute to success.', order: 67 },
        { word: 'Controversy', phonetic: '/ˈkän-trə-ˌvər-sē/', definition: 'Disagreement', definitionVi: 'Tranh cãi', example: 'A controversial issue.', order: 68 },
        { word: 'Convene', phonetic: '/kən-ˈvēn/', definition: 'Come together', definitionVi: 'Tập trung', example: 'Convene a meeting.', order: 69 },
        { word: 'Converse', phonetic: '/kən-ˈvərs/', definition: 'Have a conversation', definitionVi: 'Trò chuyện', example: 'Converse with friends.', order: 70 },
        { word: 'Convert', phonetic: '/kən-ˈvərt/', definition: 'Change form', definitionVi: 'Chuyển đổi', example: 'Convert to digital.', order: 71 },
        { word: 'Convince', phonetic: '/kən-ˈvin(t)s/', definition: 'Persuade', definitionVi: 'Thuyết phục', example: 'Convince the audience.', order: 72 },
        { word: 'Cooperate', phonetic: '/kō-ˈä-pə-ˌrāt/', definition: 'Work together', definitionVi: 'Hợp tác', example: 'Cooperate effectively.', order: 73 },
        { word: 'Coordinate', phonetic: '/kō-ˈȯr-də-ˌnāt/', definition: 'Organize harmoniously', definitionVi: 'Phối hợp', example: 'Coordinate activities.', order: 74 },
        { word: 'Core', phonetic: '/ˈkȯr/', definition: 'Central or essential', definitionVi: 'Cốt lõi', example: 'Core values.', order: 75 },
        { word: 'Corporate', phonetic: '/ˈkȯr-p(ə-)rət/', definition: 'Relating to business', definitionVi: 'Doanh nghiệp', example: 'Corporate culture.', order: 76 },
        { word: 'Correspond', phonetic: '/ˌkȯr-ə-ˈspänd/', definition: 'Match or communicate', definitionVi: 'Tương ứng', example: 'Correspond with facts.', order: 77 },
        { word: 'Couple', phonetic: '/ˈkə-pəl/', definition: 'A pair', definitionVi: 'Cặp', example: 'A couple of days.', order: 78 },
        { word: 'Create', phonetic: '/krē-ˈāt/', definition: 'Bring into existence', definitionVi: 'Tạo ra', example: 'Create opportunities.', order: 79 },
        { word: 'Credit', phonetic: '/ˈkre-dit/', definition: 'Recognition', definitionVi: 'Tín dụng', example: 'Give credit.', order: 80 },
        { word: 'Criteria', phonetic: '/krī-ˈtir-ē-ə/', definition: 'Standards for judgment', definitionVi: 'Tiêu chí', example: 'Meet the criteria.', order: 81 },
        { word: 'Crucial', phonetic: '/ˈkrü-shəl/', definition: 'Extremely important', definitionVi: 'Quan trọng', example: 'A crucial decision.', order: 82 },
        { word: 'Culture', phonetic: '/ˈkəl-chər/', definition: 'Customs and beliefs', definitionVi: 'Văn hóa', example: 'Respect culture.', order: 83 },
        { word: 'Currency', phonetic: '/ˈkər-ən(t)-sē/', definition: 'Money in use', definitionVi: 'Tiền tệ', example: 'Foreign currency.', order: 84 },
        { word: 'Cycle', phonetic: '/ˈsī-kəl/', definition: 'A series of events', definitionVi: 'Chu kỳ', example: 'The life cycle.', order: 85 },
        { word: 'Data', phonetic: '/ˈdā-tə/', definition: 'Facts and statistics', definitionVi: 'Dữ liệu', example: 'Collect data.', order: 86 },
        { word: 'Debate', phonetic: '/di-ˈbāt/', definition: 'A formal discussion', definitionVi: 'Tranh luận', example: 'A heated debate.', order: 87 },
        { word: 'Decade', phonetic: '/ˈde-ˌkād/', definition: 'A period of ten years', definitionVi: 'Thập kỷ', example: 'Over a decade.', order: 88 },
        { word: 'Decline', phonetic: '/di-ˈklīn/', definition: 'Decrease or refuse', definitionVi: 'Suy giảm', example: 'Decline the offer.', order: 89 },
        { word: 'Deduce', phonetic: '/di-ˈdüs/', definition: 'Infer or conclude', definitionVi: 'Suy luận', example: 'Deduce from evidence.', order: 90 },
        { word: 'Define', phonetic: '/di-ˈfīn/', definition: 'State the meaning', definitionVi: 'Định nghĩa', example: 'Define terms clearly.', order: 91 },
        { word: 'Definite', phonetic: '/ˈde-fə-nət/', definition: 'Certain or clear', definitionVi: 'Chắc chắn', example: 'A definite answer.', order: 92 },
        { word: 'Demonstrate', phonetic: '/ˈde-mən-ˌstrāt/', definition: 'Show clearly', definitionVi: 'Chứng minh', example: 'Demonstrate ability.', order: 93 },
        { word: 'Denote', phonetic: '/di-ˈnōt/', definition: 'Indicate or signify', definitionVi: 'Biểu thị', example: 'Denote importance.', order: 94 },
        { word: 'Deny', phonetic: '/di-ˈnī/', definition: 'Refuse to admit', definitionVi: 'Phủ nhận', example: 'Deny the accusation.', order: 95 },
        { word: 'Depress', phonetic: '/di-ˈpres/', definition: 'Make sad', definitionVi: 'Làm chán nản', example: 'The news depressed him.', order: 96 },
        { word: 'Derive', phonetic: '/di-ˈrīv/', definition: 'Obtain from', definitionVi: 'Bắt nguồn', example: 'Derive from research.', order: 97 },
        { word: 'Design', phonetic: '/di-ˈzīn/', definition: 'Plan or create', definitionVi: 'Thiết kế', example: 'Design a system.', order: 98 },
        { word: 'Despite', phonetic: '/di-ˈspīt/', definition: 'In spite of', definitionVi: 'Mặc dù', example: 'Despite difficulties.', order: 99 },
        { word: 'Detect', phonetic: '/di-ˈtekt/', definition: 'Discover or identify', definitionVi: 'Phát hiện', example: 'Detect problems early.', order: 100 },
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
        `INSERT INTO flashcards (lessonId, word, phonetic, definition, definitionVi, example, \`order\`) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [lessonId, card.word, card.phonetic, card.definition, card.definitionVi, card.example || null, card.order]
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

  // Helper function to generate test questions automatically from flashcards
  private generateTestQuestions(
    flashcards: Omit<Flashcard, 'id' | 'lessonId'>[],
    testType: TestType = 'multiple-choice'
  ): (Omit<TestQuestion, 'id' | 'lessonId' | 'options'> & { options: string[]; testType: TestType; questionText?: string; matchingPairs?: { word: string; definition: string }[] })[] {
    if (testType === 'matching') {
      // Generate matching questions - divide flashcards into groups of 5
      // Each group becomes one matching question
      const shuffledFlashcards = [...flashcards].sort(() => Math.random() - 0.5);
      const WORDS_PER_QUESTION = 5;
      const questions: (Omit<TestQuestion, 'id' | 'lessonId' | 'options'> & { options: string[]; testType: TestType; questionText?: string; matchingPairs?: { word: string; definition: string }[] })[] = [];
      
      // Divide flashcards into groups of 5 (last group may have fewer)
      for (let i = 0; i < shuffledFlashcards.length; i += WORDS_PER_QUESTION) {
        const group = shuffledFlashcards.slice(i, i + WORDS_PER_QUESTION);
        
        questions.push({
          word: '',
          correctAnswer: JSON.stringify(group.map(card => ({ word: card.word, definition: card.definition }))),
          options: [],
          order: Math.floor(i / WORDS_PER_QUESTION) + 1,
          testType: 'matching',
          matchingPairs: group.map(card => ({ word: card.word, definition: card.definition })),
        });
      }
      
      return questions;
    }
    
    if (testType === 'fill-blank') {
      // Generate fill-in-the-blank questions
      return flashcards.map((card, index) => {
        // Get 3 random words from other cards as wrong options
        const otherWords = flashcards
          .filter((_, i) => i !== index)
          .map(c => c.word)
          .sort(() => Math.random() - 0.5)
          .slice(0, 3);
        
        // Create a sentence with blank using the example or a simple template
        let questionText = '';
        if (card.example) {
          // Replace the word in the example with blank
          questionText = card.example.replace(new RegExp(`\\b${card.word}\\b`, 'gi'), '______');
        } else {
          // Create a simple sentence template
          questionText = `The word "______" means: ${card.definition}`;
        }
        
        // If example doesn't contain the word, create a different template
        if (questionText === card.example) {
          questionText = `Fill in the blank: "______" means ${card.definition}`;
        }
        
        const options = [card.word, ...otherWords].sort(() => Math.random() - 0.5);
        
        return {
          word: card.word,
          correctAnswer: card.word,
          options: options.length === 4 ? options : [...options, 'Other'],
          order: card.order,
          testType: 'fill-blank',
          questionText,
        };
      });
    }
    
    // Default: multiple-choice (word -> definition)
    return flashcards.map((card, index) => {
      // Get 3 random definitions from other cards in the same lesson as wrong options
      const otherDefinitions = flashcards
        .filter((_, i) => i !== index)
        .map(c => c.definition)
        .sort(() => Math.random() - 0.5)
        .slice(0, 3);
      
      // Combine correct answer with wrong options and shuffle
      const options = [card.definition, ...otherDefinitions].sort(() => Math.random() - 0.5);
      
      return {
        word: card.word,
        correctAnswer: card.definition,
        options: options.length === 4 ? options : [...options, 'Other'],
        order: card.order,
        testType: 'multiple-choice',
      };
    });
  }

  private getTestQuestionsForLesson(lessonTitle: string, lessonId: number, testType: TestType = 'multiple-choice'): (Omit<TestQuestion, 'id' | 'lessonId' | 'options'> & { options: string[]; testType: TestType; questionText?: string; matchingPairs?: { word: string; definition: string }[] })[] {
    // Generate test questions automatically from flashcards
    const flashcards = this.getFlashcardsForLesson(lessonTitle, lessonId);
    return this.generateTestQuestions(flashcards, testType);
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
    
    // Ensure IELTS lessons exist
    await this.ensureIELTSLessons();
    
    return await this.db.getAllAsync<Lesson>('SELECT * FROM lessons ORDER BY category, id');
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
    definitionVi: string;
    example: string | null;
    order: number;
  }): Promise<number> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');
    const result = await this.db.runAsync(
      `INSERT INTO flashcards (lessonId, word, phonetic, definition, definitionVi, example, \`order\`) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        flashcard.lessonId,
        flashcard.word,
        flashcard.phonetic,
        flashcard.definition,
        flashcard.definitionVi,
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
  async saveTestResult(lessonId: number, score: number, totalQuestions: number, testType?: TestType): Promise<void> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');
    await this.db.runAsync(
      'INSERT INTO test_results (lessonId, score, totalQuestions, testType) VALUES (?, ?, ?, ?)',
      [lessonId, score, totalQuestions, testType || null]
    );
  }

  async getTestResults(lessonId?: number, testType?: TestType): Promise<TestResult[]> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');
    if (lessonId) {
      if (testType) {
        return await this.db.getAllAsync<TestResult>(
          'SELECT * FROM test_results WHERE lessonId = ? AND testType = ? ORDER BY completedAt DESC',
          [lessonId, testType]
        );
      }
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

  // Studied flashcards methods
  async markFlashcardAsStudied(flashcardId: number, lessonId: number): Promise<void> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');
    
    // Check if already marked
    const existing = await this.db.getFirstAsync<{ id: number }>(
      'SELECT id FROM studied_flashcards WHERE flashcardId = ?',
      [flashcardId]
    );
    
    if (!existing) {
      await this.db.runAsync(
        'INSERT INTO studied_flashcards (flashcardId, lessonId) VALUES (?, ?)',
        [flashcardId, lessonId]
      );
      
      // Update user progress
      const flashcards = await this.getFlashcardsByLessonId(lessonId);
      const studiedCount = await this.getStudiedFlashcardsCount(lessonId);
      const newMastery = flashcards.length > 0 ? (studiedCount / flashcards.length) * 100 : 0;
      
      await this.updateProgress(lessonId, studiedCount, newMastery);
    }
  }

  async getStudiedFlashcardsCount(lessonId: number): Promise<number> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');
    const result = await this.db.getFirstAsync<{ count: number }>(
      'SELECT COUNT(*) as count FROM studied_flashcards WHERE lessonId = ?',
      [lessonId]
    );
    return result?.count || 0;
  }

  async getStudiedFlashcardIds(lessonId: number): Promise<number[]> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');
    const results = await this.db.getAllAsync<{ flashcardId: number }>(
      'SELECT flashcardId FROM studied_flashcards WHERE lessonId = ?',
      [lessonId]
    );
    return results.map(r => r.flashcardId);
  }

  async isFlashcardStudied(flashcardId: number): Promise<boolean> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');
    const result = await this.db.getFirstAsync<{ id: number }>(
      'SELECT id FROM studied_flashcards WHERE flashcardId = ?',
      [flashcardId]
    );
    return !!result;
  }

  async getLastStudiedFlashcardIndex(lessonId: number): Promise<number> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');
    
    // Get the flashcard with highest order that has been studied
    const result = await this.db.getFirstAsync<{ maxOrder: number }>(
      `SELECT MAX(f.\`order\`) as maxOrder 
       FROM flashcards f 
       INNER JOIN studied_flashcards sf ON f.id = sf.flashcardId 
       WHERE f.lessonId = ?`,
      [lessonId]
    );
    
    if (!result || !result.maxOrder) {
      return 0; // No flashcards studied yet, start from beginning
    }
    
    // Find the index of this flashcard in the ordered list
    const allFlashcards = await this.db.getAllAsync<{ id: number; order: number }>(
      'SELECT id, `order` FROM flashcards WHERE lessonId = ? ORDER BY `order`',
      [lessonId]
    );
    
    const index = allFlashcards.findIndex(f => f.order === result.maxOrder);
    return index >= 0 ? index : 0;
  }

  async resetLessonProgress(lessonId: number): Promise<void> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');
    
    // Delete all studied flashcards for this lesson
    await this.db.runAsync(
      'DELETE FROM studied_flashcards WHERE lessonId = ?',
      [lessonId]
    );
    
    // Reset user progress
    await this.updateProgress(lessonId, 0, 0);
    
    // Delete test results for this lesson
    await this.db.runAsync(
      'DELETE FROM test_results WHERE lessonId = ?',
      [lessonId]
    );
  }

  // Get test questions only for studied flashcards
  async getTestQuestionsForStudiedFlashcards(lessonId: number, testType: TestType = 'multiple-choice'): Promise<(Omit<TestQuestion, 'id' | 'lessonId' | 'options'> & { options: string[]; testType: TestType; questionText?: string; matchingPairs?: { word: string; definition: string }[] })[]> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');
    
    // Get studied flashcard IDs
    const studiedIds = await this.getStudiedFlashcardIds(lessonId);
    
    if (studiedIds.length === 0) {
      return [];
    }
    
    // Get flashcards for these IDs
    const placeholders = studiedIds.map(() => '?').join(',');
    const studiedFlashcards = await this.db.getAllAsync<Flashcard>(
      `SELECT * FROM flashcards WHERE id IN (${placeholders}) ORDER BY \`order\``,
      studiedIds
    );
    
    // Generate test questions from studied flashcards
    return this.generateTestQuestions(studiedFlashcards, testType);
  }

  // Grammar methods
  async getAllGrammarRules(): Promise<GrammarRule[]> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');
    
    // Ensure grammar rules are seeded
    await this.ensureGrammarRules();
    
    const rules = await this.db.getAllAsync<{ id: number; title: string; description: string; descriptionVi: string | null; difficulty: string; examples: string; usage: string | null; usageVi: string | null; createdAt: string }>(
      'SELECT * FROM grammar_rules ORDER BY difficulty, id'
    );
    
    return rules.map(rule => ({
      ...rule,
      difficulty: rule.difficulty as 'Beginner' | 'Intermediate' | 'Advanced',
      examples: JSON.parse(rule.examples) as string[],
      usage: rule.usage || undefined,
      descriptionVi: rule.descriptionVi || undefined,
      usageVi: rule.usageVi || undefined,
    }));
  }

  async getGrammarRuleById(id: number): Promise<GrammarRule | null> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');
    const rule = await this.db.getFirstAsync<{ id: number; title: string; description: string; descriptionVi: string | null; difficulty: string; examples: string; usage: string | null; usageVi: string | null; createdAt: string }>(
      'SELECT * FROM grammar_rules WHERE id = ?',
      [id]
    );
    if (!rule) return null;
    return {
      ...rule,
      difficulty: rule.difficulty as 'Beginner' | 'Intermediate' | 'Advanced',
      examples: JSON.parse(rule.examples) as string[],
      usage: rule.usage || undefined,
      descriptionVi: rule.descriptionVi || undefined,
      usageVi: rule.usageVi || undefined,
    };
  }

  async markGrammarRuleAsStudied(ruleId: number): Promise<void> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');
    
    const existing = await this.db.getFirstAsync<{ id: number }>(
      'SELECT id FROM studied_grammar_rules WHERE ruleId = ?',
      [ruleId]
    );
    
    if (!existing) {
      await this.db.runAsync(
        'INSERT INTO studied_grammar_rules (ruleId) VALUES (?)',
        [ruleId]
      );
    }
  }

  async unmarkGrammarRuleAsStudied(ruleId: number): Promise<void> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');
    
    await this.db.runAsync(
      'DELETE FROM studied_grammar_rules WHERE ruleId = ?',
      [ruleId]
    );
  }

  async unmarkAllGrammarRulesByDifficulty(difficulty: string): Promise<void> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');
    
    // Get all rule IDs for this difficulty
    const rules = await this.db.getAllAsync<{ id: number }>(
      'SELECT id FROM grammar_rules WHERE difficulty = ?',
      [difficulty]
    );
    
    const ruleIds = rules.map(r => r.id);
    if (ruleIds.length > 0) {
      const placeholders = ruleIds.map(() => '?').join(',');
      await this.db.runAsync(
        `DELETE FROM studied_grammar_rules WHERE ruleId IN (${placeholders})`,
        ruleIds
      );
    }
  }

  async getStudiedGrammarRules(): Promise<StudiedGrammarRule[]> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');
    return await this.db.getAllAsync<StudiedGrammarRule>(
      'SELECT * FROM studied_grammar_rules ORDER BY studiedAt DESC'
    );
  }

  async getGrammarTestQuestions(ruleId?: number): Promise<(Omit<GrammarTestQuestion, 'id' | 'options'> & { options: string[] })[]> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');
    
    let query = 'SELECT * FROM grammar_test_questions';
    const params: any[] = [];
    
    if (ruleId) {
      query += ' WHERE ruleId = ?';
      params.push(ruleId);
    }
    
    query += ' ORDER BY `order`';
    
    const questions = await this.db.getAllAsync<{ id: number; ruleId: number; question: string; correctAnswer: string; options: string; explanation: string | null; order: number }>(
      query,
      params
    );
    
    // Remove duplicates before returning (in case there are any)
    const uniqueQuestionsMap = new Map<string, typeof questions[0]>();
    for (const q of questions) {
      const key = q.question.trim().toLowerCase();
      if (!uniqueQuestionsMap.has(key)) {
        uniqueQuestionsMap.set(key, q);
      }
    }
    
    const uniqueQuestions = Array.from(uniqueQuestionsMap.values());
    
    return uniqueQuestions.map(q => ({
      ruleId: q.ruleId,
      question: q.question,
      correctAnswer: q.correctAnswer,
      options: JSON.parse(q.options) as string[],
      explanation: q.explanation || undefined,
      order: q.order,
    }));
  }

  async removeDuplicateGrammarQuestions(): Promise<void> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');
    
    // Get all questions grouped by ruleId
    const allQuestions = await this.db.getAllAsync<{ id: number; ruleId: number; question: string; correctAnswer: string; options: string; explanation: string | null; order: number }>(
      'SELECT * FROM grammar_test_questions ORDER BY ruleId, `order`'
    );
    
    // Group by ruleId
    const questionsByRule = new Map<number, typeof allQuestions>();
    for (const q of allQuestions) {
      if (!questionsByRule.has(q.ruleId)) {
        questionsByRule.set(q.ruleId, []);
      }
      questionsByRule.get(q.ruleId)!.push(q);
    }
    
    // For each rule, remove duplicates
    for (const [ruleId, questions] of questionsByRule.entries()) {
      const seenQuestions = new Map<string, number>(); // question text -> first id
      const idsToDelete: number[] = [];
      
      for (const q of questions) {
        const normalizedQuestion = q.question.trim().toLowerCase();
        if (seenQuestions.has(normalizedQuestion)) {
          // This is a duplicate, mark for deletion (keep the first one)
          idsToDelete.push(q.id);
        } else {
          seenQuestions.set(normalizedQuestion, q.id);
        }
      }
      
      // Delete duplicates
      if (idsToDelete.length > 0) {
        const placeholders = idsToDelete.map(() => '?').join(',');
        await this.db.runAsync(
          `DELETE FROM grammar_test_questions WHERE id IN (${placeholders})`,
          idsToDelete
        );
        console.log(`Removed ${idsToDelete.length} duplicate questions for ruleId ${ruleId}`);
      }
    }
  }

  async regenerateGrammarQuestionsForRule(ruleId: number): Promise<void> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');
    
    // Get the rule
    const rule = await this.getGrammarRuleById(ruleId);
    if (!rule) return;
    
    // Delete all existing questions for this rule
    await this.db.runAsync('DELETE FROM grammar_test_questions WHERE ruleId = ?', [ruleId]);
    
    // Generate new questions
    const examples = rule.examples;
    const testQuestions = this.generateGrammarTestQuestions(
      { title: rule.title, description: rule.description, examples },
      ruleId
    );
    
    // Insert new questions
    for (const question of testQuestions) {
      await this.db.runAsync(
        `INSERT INTO grammar_test_questions (ruleId, question, correctAnswer, options, explanation, \`order\`) VALUES (?, ?, ?, ?, ?, ?)`,
        [ruleId, question.question, question.correctAnswer, JSON.stringify(question.options), question.explanation || null, question.order]
      );
    }
    
    console.log(`Regenerated ${testQuestions.length} questions for rule: ${rule.title}`);
  }

  async ensureGrammarRules(): Promise<void> {
    await this.ensureInitialized();
    if (!this.db) return;

    // Check if descriptionVi column exists, if not, add it
    try {
      await this.db.execAsync(`
        ALTER TABLE grammar_rules ADD COLUMN descriptionVi TEXT;
      `);
    } catch (error) {
      // Column might already exist, ignore error
    }

    try {
      await this.db.execAsync(`
        ALTER TABLE grammar_rules ADD COLUMN usageVi TEXT;
      `);
    } catch (error) {
      // Column might already exist, ignore error
    }

    const existingRules = await this.db.getFirstAsync<{ count: number }>(
      'SELECT COUNT(*) as count FROM grammar_rules'
    );
    
    if (!existingRules || existingRules.count === 0) {
      console.log('Grammar rules not found, seeding them...');
      await this.seedGrammarRules();
    } else {
      // Check and update questions for existing rules that have less than 3 questions
      console.log('Checking and updating grammar test questions...');
      const allRules = await this.db.getAllAsync<{ id: number; title: string; description: string; examples: string }>(
        'SELECT id, title, description, examples FROM grammar_rules'
      );
      
      for (const rule of allRules) {
        const questionCount = await this.db.getFirstAsync<{ count: number }>(
          'SELECT COUNT(*) as count FROM grammar_test_questions WHERE ruleId = ?',
          [rule.id]
        );
        
        if (!questionCount || questionCount.count < 100) {
          // Delete old questions and regenerate to have 100 questions per rule
          await this.db.runAsync('DELETE FROM grammar_test_questions WHERE ruleId = ?', [rule.id]);
          const examples = JSON.parse(rule.examples) as string[];
          const testQuestions = this.generateGrammarTestQuestions(
            { title: rule.title, description: rule.description, examples },
            rule.id
          );
          
          // Remove duplicates before inserting
          const uniqueQuestions = new Map<string, typeof testQuestions[0]>();
          for (const q of testQuestions) {
            const key = q.question.trim().toLowerCase();
            if (!uniqueQuestions.has(key)) {
              uniqueQuestions.set(key, q);
            }
          }
          
          const finalQuestions = Array.from(uniqueQuestions.values());
          for (const question of finalQuestions) {
            await this.db.runAsync(
              `INSERT INTO grammar_test_questions (ruleId, question, correctAnswer, options, explanation, \`order\`) VALUES (?, ?, ?, ?, ?, ?)`,
              [rule.id, question.question, question.correctAnswer, JSON.stringify(question.options), question.explanation || null, question.order]
            );
          }
          console.log(`Generated ${finalQuestions.length} unique questions for rule: ${rule.title}`);
        } else {
          // Even if we have 100+, check and remove duplicates
          const allQuestions = await this.db.getAllAsync<{ id: number; question: string }>(
            'SELECT id, question FROM grammar_test_questions WHERE ruleId = ?',
            [rule.id]
          );
          
          const seenQuestions = new Map<string, number>();
          const idsToDelete: number[] = [];
          
          for (const q of allQuestions) {
            const normalizedQuestion = q.question.trim().toLowerCase();
            if (seenQuestions.has(normalizedQuestion)) {
              idsToDelete.push(q.id);
            } else {
              seenQuestions.set(normalizedQuestion, q.id);
            }
          }
          
          if (idsToDelete.length > 0) {
            const placeholders = idsToDelete.map(() => '?').join(',');
            await this.db.runAsync(
              `DELETE FROM grammar_test_questions WHERE id IN (${placeholders})`,
              idsToDelete
            );
            console.log(`Removed ${idsToDelete.length} duplicate questions for rule: ${rule.title}`);
            
            // If after removing duplicates we have less than 100, regenerate
            const newCount = await this.db.getFirstAsync<{ count: number }>(
              'SELECT COUNT(*) as count FROM grammar_test_questions WHERE ruleId = ?',
              [rule.id]
            );
            if (newCount && newCount.count < 100) {
              await this.regenerateGrammarQuestionsForRule(rule.id);
            }
          }
        }
      }
    }
  }

  private async seedGrammarRules(): Promise<void> {
    if (!this.db) return;

    const grammarRules = [
      // 1. 12 THÌ CƠ BẢN - PRESENT TENSES
      {
        title: 'Present Simple',
        description: 'Use the present simple to talk about habits, routines, and general truths.',
        descriptionVi: 'Sử dụng thì hiện tại đơn để nói về thói quen, thói quen hàng ngày và sự thật chung.',
        difficulty: 'Beginner' as const,
        examples: [
          'I go to school every day.',
          'She likes coffee.',
          'The sun rises in the east.',
        ],
        usage: 'Subject + base verb (+ s/es for third person singular)',
        usageVi: 'Chủ ngữ + động từ nguyên mẫu (+ s/es cho ngôi thứ ba số ít)',
      },
      {
        title: 'Present Continuous',
        description: 'Use the present continuous to talk about actions happening now or temporary situations.',
        descriptionVi: 'Sử dụng thì hiện tại tiếp diễn để nói về hành động đang xảy ra ngay bây giờ hoặc tình huống tạm thời.',
        difficulty: 'Beginner' as const,
        examples: [
          'I am studying English now.',
          'She is reading a book.',
          'They are playing football.',
        ],
        usage: 'Subject + am/is/are + verb + ing',
        usageVi: 'Chủ ngữ + am/is/are + động từ + ing',
      },
      {
        title: 'Present Perfect',
        description: 'Use the present perfect to talk about past actions with present relevance or unfinished time periods.',
        descriptionVi: 'Sử dụng thì hiện tại hoàn thành để nói về hành động trong quá khứ có liên quan đến hiện tại hoặc khoảng thời gian chưa kết thúc.',
        difficulty: 'Intermediate' as const,
        examples: [
          'I have lived here for five years.',
          'She has finished her work.',
          'Have you ever been to Paris?',
        ],
        usage: 'Subject + have/has + past participle',
        usageVi: 'Chủ ngữ + have/has + quá khứ phân từ',
      },
      {
        title: 'Present Perfect Continuous',
        description: 'Use the present perfect continuous to talk about actions that started in the past and continue to the present.',
        descriptionVi: 'Sử dụng thì hiện tại hoàn thành tiếp diễn để nói về hành động bắt đầu trong quá khứ và tiếp tục đến hiện tại.',
        difficulty: 'Intermediate' as const,
        examples: [
          'I have been studying for three hours.',
          'She has been working here since 2020.',
          'They have been waiting for the bus.',
        ],
        usage: 'Subject + have/has + been + verb + ing',
        usageVi: 'Chủ ngữ + have/has + been + động từ + ing',
      },
      // PAST TENSES
      {
        title: 'Past Simple',
        description: 'Use the past simple to talk about completed actions in the past.',
        descriptionVi: 'Sử dụng thì quá khứ đơn để nói về hành động đã hoàn thành trong quá khứ.',
        difficulty: 'Beginner' as const,
        examples: [
          'I went to the store yesterday.',
          'She finished her homework.',
          'They played tennis last week.',
        ],
        usage: 'Subject + past tense verb',
        usageVi: 'Chủ ngữ + động từ quá khứ',
      },
      {
        title: 'Past Continuous',
        description: 'Use the past continuous to talk about actions that were in progress at a specific time in the past.',
        descriptionVi: 'Sử dụng thì quá khứ tiếp diễn để nói về hành động đang diễn ra tại một thời điểm cụ thể trong quá khứ.',
        difficulty: 'Beginner' as const,
        examples: [
          'I was studying when you called.',
          'She was reading a book at 8 PM.',
          'They were playing football yesterday.',
        ],
        usage: 'Subject + was/were + verb + ing',
        usageVi: 'Chủ ngữ + was/were + động từ + ing',
      },
      {
        title: 'Past Perfect',
        description: 'Use the past perfect to talk about an action that happened before another past action.',
        descriptionVi: 'Sử dụng thì quá khứ hoàn thành để nói về hành động xảy ra trước một hành động quá khứ khác.',
        difficulty: 'Intermediate' as const,
        examples: [
          'I had finished dinner when she arrived.',
          'They had left before we got there.',
          'She had studied English before moving to London.',
        ],
        usage: 'Subject + had + past participle',
        usageVi: 'Chủ ngữ + had + quá khứ phân từ',
      },
      {
        title: 'Past Perfect Continuous',
        description: 'Use the past perfect continuous to talk about actions that were ongoing before another past action.',
        descriptionVi: 'Sử dụng thì quá khứ hoàn thành tiếp diễn để nói về hành động đang diễn ra trước một hành động quá khứ khác.',
        difficulty: 'Intermediate' as const,
        examples: [
          'I had been studying for two hours when she arrived.',
          'They had been waiting for an hour before the bus came.',
          'She had been working there for five years.',
        ],
        usage: 'Subject + had + been + verb + ing',
        usageVi: 'Chủ ngữ + had + been + động từ + ing',
      },
      // FUTURE TENSES
      {
        title: 'Future with Will',
        description: 'Use "will" to talk about future predictions, promises, or spontaneous decisions.',
        descriptionVi: 'Sử dụng "will" để nói về dự đoán tương lai, lời hứa hoặc quyết định tự phát.',
        difficulty: 'Beginner' as const,
        examples: [
          'I will help you tomorrow.',
          'It will rain later.',
          'She will call you soon.',
        ],
        usage: 'Subject + will + base verb',
        usageVi: 'Chủ ngữ + will + động từ nguyên mẫu',
      },
      {
        title: 'Future with Going to',
        description: 'Use "going to" to talk about future plans or intentions.',
        descriptionVi: 'Sử dụng "going to" để nói về kế hoạch hoặc ý định trong tương lai.',
        difficulty: 'Beginner' as const,
        examples: [
          'I am going to study English next year.',
          'She is going to visit Paris.',
          'They are going to buy a new car.',
        ],
        usage: 'Subject + am/is/are + going to + base verb',
        usageVi: 'Chủ ngữ + am/is/are + going to + động từ nguyên mẫu',
      },
      {
        title: 'Future Continuous',
        description: 'Use the future continuous to talk about actions that will be in progress at a specific time in the future.',
        descriptionVi: 'Sử dụng thì tương lai tiếp diễn để nói về hành động sẽ đang diễn ra tại một thời điểm cụ thể trong tương lai.',
        difficulty: 'Intermediate' as const,
        examples: [
          'I will be studying at 8 PM tomorrow.',
          'She will be working when you arrive.',
          'They will be traveling next week.',
        ],
        usage: 'Subject + will + be + verb + ing',
        usageVi: 'Chủ ngữ + will + be + động từ + ing',
      },
      {
        title: 'Future Perfect',
        description: 'Use the future perfect to talk about actions that will be completed before a specific time in the future.',
        descriptionVi: 'Sử dụng thì tương lai hoàn thành để nói về hành động sẽ được hoàn thành trước một thời điểm cụ thể trong tương lai.',
        difficulty: 'Intermediate' as const,
        examples: [
          'I will have finished my homework by 8 PM.',
          'She will have graduated by next year.',
          'They will have arrived by the time we leave.',
        ],
        usage: 'Subject + will + have + past participle',
        usageVi: 'Chủ ngữ + will + have + quá khứ phân từ',
      },
      // 2. LOẠI TỪ - PARTS OF SPEECH
      {
        title: 'Pronouns (Đại từ)',
        description: 'Pronouns replace nouns to avoid repetition. Types include personal, possessive, reflexive, and relative pronouns.',
        descriptionVi: 'Đại từ thay thế danh từ để tránh lặp lại. Các loại bao gồm đại từ nhân xưng, sở hữu, phản thân và quan hệ.',
        difficulty: 'Beginner' as const,
        examples: [
          'I, you, he, she, it, we, they (personal)',
          'This is my book. It is mine. (possessive)',
          'I hurt myself. (reflexive)',
        ],
        usage: 'Pronouns replace nouns: subject pronouns (I, you, he), object pronouns (me, you, him), possessive pronouns (mine, yours)',
        usageVi: 'Đại từ thay thế danh từ: đại từ chủ ngữ (I, you, he), đại từ tân ngữ (me, you, him), đại từ sở hữu (mine, yours)',
      },
      {
        title: 'Nouns (Danh từ)',
        description: 'Nouns are words that name people, places, things, or ideas. They can be countable or uncountable, singular or plural.',
        descriptionVi: 'Danh từ là từ chỉ tên người, địa điểm, vật hoặc ý tưởng. Chúng có thể đếm được hoặc không đếm được, số ít hoặc số nhiều.',
        difficulty: 'Beginner' as const,
        examples: [
          'book (countable), water (uncountable)',
          'one book, two books (singular/plural)',
          'The teacher is kind. (common noun)',
        ],
        usage: 'Countable nouns: a/an + singular, plural form. Uncountable nouns: no article or "some"',
        usageVi: 'Danh từ đếm được: a/an + số ít, dạng số nhiều. Danh từ không đếm được: không có mạo từ hoặc "some"',
      },
      {
        title: 'Adjectives (Tính từ)',
        description: 'Adjectives describe or modify nouns. They can be used before nouns or after linking verbs.',
        descriptionVi: 'Tính từ mô tả hoặc bổ nghĩa cho danh từ. Chúng có thể được dùng trước danh từ hoặc sau động từ nối.',
        difficulty: 'Beginner' as const,
        examples: [
          'a beautiful flower',
          'The flower is beautiful.',
          'She is very intelligent.',
        ],
        usage: 'Adjective + noun, or be + adjective. Comparative: -er/more, Superlative: -est/most',
        usageVi: 'Tính từ + danh từ, hoặc be + tính từ. So sánh hơn: -er/more, So sánh nhất: -est/most',
      },
      {
        title: 'Verbs (Động từ)',
        description: 'Verbs express actions, states, or occurrences. They can be regular or irregular, transitive or intransitive.',
        descriptionVi: 'Động từ diễn đạt hành động, trạng thái hoặc sự việc. Chúng có thể là động từ có quy tắc hoặc bất quy tắc, ngoại động từ hoặc nội động từ.',
        difficulty: 'Beginner' as const,
        examples: [
          'I play football. (action verb)',
          'She is happy. (linking verb)',
          'They have finished. (auxiliary verb)',
        ],
        usage: 'Subject + verb + object. Verbs change form based on tense, person, and number',
        usageVi: 'Chủ ngữ + động từ + tân ngữ. Động từ thay đổi dạng theo thì, ngôi và số',
      },
      {
        title: 'Adverbs (Trạng từ)',
        description: 'Adverbs modify verbs, adjectives, or other adverbs. They often end in -ly and answer questions like how, when, where.',
        descriptionVi: 'Trạng từ bổ nghĩa cho động từ, tính từ hoặc trạng từ khác. Chúng thường kết thúc bằng -ly và trả lời câu hỏi như thế nào, khi nào, ở đâu.',
        difficulty: 'Beginner' as const,
        examples: [
          'She speaks English fluently.',
          'He runs very quickly.',
          'They arrived yesterday.',
        ],
        usage: 'Adverb + verb, or adverb + adjective. Many adverbs end in -ly',
        usageVi: 'Trạng từ + động từ, hoặc trạng từ + tính từ. Nhiều trạng từ kết thúc bằng -ly',
      },
      {
        title: 'Quantifiers (Lượng từ)',
        description: 'Quantifiers indicate quantity. They include words like some, any, many, much, few, little, a lot of.',
        difficulty: 'Beginner' as const,
        examples: [
          'I have some books. (countable)',
          'There is much water. (uncountable)',
          'She has a lot of friends.',
        ],
        usage: 'Some/any with countable/uncountable. Many/few with countable. Much/little with uncountable',
      },
      {
        title: 'Prepositions (Giới từ)',
        description: 'Prepositions show relationships between nouns/pronouns and other words. Common prepositions: in, on, at, by, for, with.',
        difficulty: 'Beginner' as const,
        examples: [
          'The book is on the table.',
          'She lives in London.',
          'I will meet you at 3 PM.',
        ],
        usage: 'Preposition + noun/pronoun. In (places, months), on (days, surfaces), at (time, specific places)',
      },
      {
        title: 'Articles (Mạo từ)',
        description: 'Articles (a, an, the) are used before nouns. "A/an" is indefinite, "the" is definite.',
        difficulty: 'Beginner' as const,
        examples: [
          'I need a pen. (any pen)',
          'The pen is on the table. (specific pen)',
          'She is an engineer.',
        ],
        usage: 'a/an + singular countable noun (first mention), the + noun (specific or known)',
      },
      {
        title: 'Conjunctions (Liên từ)',
        description: 'Conjunctions connect words, phrases, or clauses. Coordinating (and, but, or) and subordinating (because, although, if).',
        difficulty: 'Beginner' as const,
        examples: [
          'I like coffee and tea.',
          'She is tired but happy.',
          'I will go if it rains.',
        ],
        usage: 'Coordinating: and, but, or, so. Subordinating: because, although, if, when, while',
      },
      // 3. CẤU TRÚC CÂU - SENTENCE STRUCTURES
      {
        title: 'Comparative Sentences (Câu so sánh)',
        description: 'Use comparatives to compare two things. Use superlatives to compare three or more things.',
        difficulty: 'Intermediate' as const,
        examples: [
          'She is taller than me. (comparative)',
          'This is the tallest building. (superlative)',
          'English is more difficult than math. (comparative with more)',
        ],
        usage: 'Comparative: -er than / more + adj + than. Superlative: the -est / the most + adj',
      },
      {
        title: 'Conditional Sentences (Câu điều kiện)',
        description: 'Use conditional sentences to talk about hypothetical situations and their consequences. Type 1 (real), Type 2 (unreal present), Type 3 (unreal past).',
        difficulty: 'Intermediate' as const,
        examples: [
          'If it rains, I will stay home. (Type 1)',
          'If I were rich, I would travel. (Type 2)',
          'If I had studied harder, I would have passed. (Type 3)',
        ],
        usage: 'If + condition, result clause. Type 1: If + present, will. Type 2: If + past, would. Type 3: If + past perfect, would have',
      },
      {
        title: 'Wish Clauses (Câu ước với wish)',
        description: 'Use "wish" to express desires or regrets about present or past situations.',
        difficulty: 'Intermediate' as const,
        examples: [
          'I wish I were rich. (present wish)',
          'I wish I had studied harder. (past regret)',
          'I wish you would come. (future wish)',
        ],
        usage: 'Wish + past (present wish), wish + past perfect (past regret), wish + would (future wish)',
      },
      {
        title: 'Active and Passive Voice (Câu chủ động/bị động)',
        description: 'Use passive voice when the action is more important than the doer, or when the doer is unknown.',
        difficulty: 'Intermediate' as const,
        examples: [
          'The book was written by Shakespeare. (passive)',
          'Shakespeare wrote the book. (active)',
          'English is spoken worldwide. (passive)',
        ],
        usage: 'Active: Subject + verb + object. Passive: Subject + be + past participle (+ by + agent)',
      },
      {
        title: 'Subjunctive Mood (Câu giả định)',
        description: 'Use the subjunctive to express wishes, suggestions, or hypothetical situations.',
        difficulty: 'Advanced' as const,
        examples: [
          'I suggest that he be present.',
          'If I were you, I would go.',
          'It is important that she arrive on time.',
        ],
        usage: 'Base form of verb (without -s) in certain structures: suggest that, important that, if I were',
      },
      {
        title: 'Imperative Sentences (Câu mệnh lệnh)',
        description: 'Use imperative sentences to give commands, instructions, or make requests.',
        difficulty: 'Beginner' as const,
        examples: [
          'Close the door, please.',
          'Don\'t smoke here.',
          'Let\'s go to the park.',
        ],
        usage: 'Base verb (no subject). Negative: Don\'t + base verb. Polite: Please + imperative',
      },
      {
        title: 'Direct and Indirect Speech (Câu trực tiếp, câu gián tiếp)',
        description: 'Direct speech quotes exact words. Indirect speech reports what someone said without quoting exactly.',
        difficulty: 'Intermediate' as const,
        examples: [
          'She said, "I am tired." (direct)',
          'She said that she was tired. (indirect)',
          'He asked, "Where are you going?" (direct)',
        ],
        usage: 'Indirect: reporting verb + that + reported clause. Tense changes: present → past, will → would',
      },
      {
        title: 'Relative Clauses (Mệnh đề quan hệ)',
        description: 'Use relative clauses to give more information about a noun. Use who/which/that/where/whose.',
        difficulty: 'Intermediate' as const,
        examples: [
          'The man who lives next door is a doctor.',
          'The book that I bought is interesting.',
          'The city where I was born is beautiful.',
        ],
        usage: 'Noun + relative pronoun (who/which/that/where/whose) + clause. Who (people), which (things), where (places)',
      },
      // 4. CÁC DẠNG CÂU HỎI - QUESTION TYPES
      {
        title: 'Wh-words (Các từ để hỏi)',
        description: 'Wh-words (what, who, where, when, why, how) are used to ask questions about specific information.',
        difficulty: 'Beginner' as const,
        examples: [
          'What is your name?',
          'Who is that person?',
          'Where do you live?',
          'When did you arrive?',
          'Why are you late?',
          'How are you?',
        ],
        usage: 'Wh-word + auxiliary + subject + main verb? What (thing), who (person), where (place), when (time), why (reason), how (manner)',
      },
      {
        title: 'Wh-questions (Câu hỏi dùng từ để hỏi)',
        description: 'Wh-questions begin with wh-words and ask for specific information. The word order changes from statements.',
        difficulty: 'Beginner' as const,
        examples: [
          'What do you want?',
          'Where are you going?',
          'How did you do that?',
        ],
        usage: 'Wh-word + auxiliary verb + subject + main verb?',
      },
      {
        title: 'Yes/No Questions',
        description: 'Yes/No questions can be answered with yes or no. They begin with auxiliary verbs (be, do, have, will, etc.).',
        difficulty: 'Beginner' as const,
        examples: [
          'Are you tired?',
          'Do you like coffee?',
          'Have you finished?',
          'Will you come?',
        ],
        usage: 'Auxiliary verb + subject + main verb?',
      },
      {
        title: 'Choice Questions (Câu hỏi lựa chọn)',
        description: 'Choice questions offer two or more options. They use "or" to connect the choices.',
        difficulty: 'Beginner' as const,
        examples: [
          'Do you want coffee or tea?',
          'Are you going by car or by bus?',
          'Would you like pizza or pasta?',
        ],
        usage: 'Question + option 1 + or + option 2?',
      },
      {
        title: 'Tag Questions (Câu hỏi đuôi)',
        description: 'Tag questions are short questions added to the end of statements to confirm or check information.',
        difficulty: 'Intermediate' as const,
        examples: [
          'You like coffee, don\'t you?',
          'She is a teacher, isn\'t she?',
          'They won\'t come, will they?',
        ],
        usage: 'Statement, + opposite auxiliary + pronoun? Positive statement → negative tag, negative statement → positive tag',
      },
      // 5. CẤU TRÚC NGỮ PHÁP - GRAMMAR STRUCTURES
      {
        title: 'Enough Structure',
        description: 'Use "enough" to indicate sufficient quantity. "Enough" comes before nouns but after adjectives/adverbs.',
        difficulty: 'Intermediate' as const,
        examples: [
          'I have enough money.',
          'She is old enough to drive.',
          'He runs fast enough.',
        ],
        usage: 'Enough + noun, adjective/adverb + enough (+ to + verb)',
      },
      {
        title: 'Suggest Structure',
        description: 'Use "suggest" to propose an idea or plan. It can be followed by a noun, gerund, or that-clause.',
        difficulty: 'Intermediate' as const,
        examples: [
          'I suggest going to the park.',
          'I suggest that we go to the park.',
          'She suggested a new plan.',
        ],
        usage: 'Suggest + noun/gerund/that + clause (subjunctive: that + subject + base verb)',
      },
      {
        title: 'Hope Structure',
        description: 'Use "hope" to express wishes or expectations about the future. It is followed by present or future tense.',
        difficulty: 'Beginner' as const,
        examples: [
          'I hope you are well.',
          'I hope to see you soon.',
          'I hope that it will rain.',
        ],
        usage: 'Hope + (that) + present/future tense, or hope + to + verb',
      },
      {
        title: 'Used to Structure',
        description: 'Use "used to" to talk about past habits or states that no longer exist.',
        difficulty: 'Intermediate' as const,
        examples: [
          'I used to smoke, but I quit.',
          'She used to live in Paris.',
          'They used to play tennis every week.',
        ],
        usage: 'Subject + used to + base verb (past habit/state). Negative: didn\'t use to. Question: Did + subject + use to?',
      },
      {
        title: 'Mind Structure',
        description: 'Use "mind" to ask for permission or express objections. It is followed by a gerund.',
        difficulty: 'Intermediate' as const,
        examples: [
          'Do you mind opening the window?',
          'Would you mind if I smoke?',
          'I don\'t mind waiting.',
        ],
        usage: 'Do/Would you mind + gerund? or Do/Would you mind if + clause?',
      },
      {
        title: 'Would you like Structure',
        description: 'Use "would you like" to make polite offers or invitations. It is more polite than "do you want".',
        difficulty: 'Beginner' as const,
        examples: [
          'Would you like some coffee?',
          'Would you like to go with me?',
          'I would like a sandwich, please.',
        ],
        usage: 'Would you like + noun? or Would you like + to + verb?',
      },
      {
        title: 'As if and As though',
        description: 'Use "as if" and "as though" to describe how something appears or seems. They are followed by past tense for unreal situations.',
        difficulty: 'Advanced' as const,
        examples: [
          'She looks as if she were tired.',
          'He acts as though he knew everything.',
          'It seems as if it were going to rain.',
        ],
        usage: 'Subject + verb + as if/as though + past tense (unreal) or present tense (possible)',
      },
      {
        title: 'Although Structure',
        description: 'Use "although" (or "though") to introduce a contrast. It means "in spite of the fact that".',
        difficulty: 'Intermediate' as const,
        examples: [
          'Although it was raining, we went out.',
          'She is happy although she is poor.',
          'Although tired, he continued working.',
        ],
        usage: 'Although + clause, main clause. Can be at the beginning or middle of the sentence',
      },
      {
        title: 'In spite of Structure',
        description: 'Use "in spite of" to express contrast. It is followed by a noun or gerund, not a clause.',
        difficulty: 'Intermediate' as const,
        examples: [
          'In spite of the rain, we went out.',
          'She succeeded in spite of difficulties.',
          'In spite of being tired, he continued.',
        ],
        usage: 'In spite of + noun/gerund, main clause. Similar to "despite"',
      },
      {
        title: 'Because of Structure',
        description: 'Use "because of" to give a reason. It is followed by a noun or gerund, not a clause.',
        difficulty: 'Beginner' as const,
        examples: [
          'We stayed home because of the rain.',
          'She was late because of traffic.',
          'Because of his help, I succeeded.',
        ],
        usage: 'Because of + noun/gerund. Different from "because" which is followed by a clause',
      },
      {
        title: 'So, Such, Too Structure',
        description: '"So" and "such" express degree. "Too" means "more than necessary".',
        difficulty: 'Intermediate' as const,
        examples: [
          'She is so beautiful.',
          'It is such a nice day.',
          'This coffee is too hot.',
          'I am too tired to go.',
        ],
        usage: 'So + adjective/adverb. Such + (a/an) + adjective + noun. Too + adjective/adverb (+ to + verb)',
      },
      {
        title: 'As Well as Structure',
        description: 'Use "as well as" to add information, similar to "and". The verb agrees with the first subject.',
        difficulty: 'Intermediate' as const,
        examples: [
          'She speaks English as well as French.',
          'He, as well as his friends, is coming.',
          'I like coffee as well as tea.',
        ],
        usage: 'Subject 1 + verb + as well as + subject 2. Verb agrees with subject 1',
      },
      {
        title: 'Not Only... But Also Structure',
        description: 'Use "not only... but also" to add emphasis when listing two things. It can be used with various structures.',
        difficulty: 'Advanced' as const,
        examples: [
          'She not only sings but also dances.',
          'Not only did she finish, but she also won.',
          'He is not only rich but also kind.',
        ],
        usage: 'Not only + clause/adj/noun, but also + clause/adj/noun. Inversion possible: Not only + auxiliary + subject + verb',
      },
      {
        title: 'Would rather Structure',
        description: 'Use "would rather" to express preference. It is followed by a base verb or a clause with past tense.',
        difficulty: 'Intermediate' as const,
        examples: [
          'I would rather stay home.',
          'I would rather you came tomorrow.',
          'Would you rather go or stay?',
        ],
        usage: 'Would rather + base verb (own preference), would rather + subject + past tense (other\'s preference)',
      },
      {
        title: 'Prefer Structure',
        description: 'Use "prefer" to express preference. It can be followed by a noun, gerund, or infinitive.',
        difficulty: 'Beginner' as const,
        examples: [
          'I prefer coffee to tea.',
          'She prefers reading to watching TV.',
          'I prefer to go by car.',
        ],
        usage: 'Prefer + noun/gerund + to + noun/gerund, or prefer + to + verb',
      },
      {
        title: 'Refuse Structure',
        description: 'Use "refuse" to indicate unwillingness to do something. It is followed by a noun or infinitive.',
        difficulty: 'Intermediate' as const,
        examples: [
          'She refused the offer.',
          'He refused to help me.',
          'They refused to answer.',
        ],
        usage: 'Refuse + noun, or refuse + to + verb',
      },
      {
        title: 'Let Structure',
        description: 'Use "let" to give permission or allow something. It is followed by object + base verb.',
        difficulty: 'Beginner' as const,
        examples: [
          'Let me help you.',
          'She let him go.',
          'They won\'t let us enter.',
        ],
        usage: 'Let + object + base verb (no "to")',
      },
      {
        title: 'Let\'s Structure',
        description: 'Use "let\'s" (let us) to make suggestions or proposals to do something together.',
        difficulty: 'Beginner' as const,
        examples: [
          'Let\'s go to the park.',
          'Let\'s have lunch together.',
          'Let\'s not argue.',
        ],
        usage: 'Let\'s + base verb. Negative: Let\'s not + base verb',
      },
      {
        title: 'Difficult Structure',
        description: 'Use "difficult" with "it is" or "find" structure. Followed by infinitive or for + object + infinitive.',
        difficulty: 'Intermediate' as const,
        examples: [
          'It is difficult to learn English.',
          'I find it difficult to understand.',
          'It is difficult for me to speak.',
        ],
        usage: 'It is difficult + to + verb, or find it difficult + to + verb, or it is difficult for + object + to + verb',
      },
      {
        title: 'Promise Structure',
        description: 'Use "promise" to make a commitment. It is followed by a noun, infinitive, or that-clause.',
        difficulty: 'Beginner' as const,
        examples: [
          'I promise to help you.',
          'She promised that she would come.',
          'He made a promise.',
        ],
        usage: 'Promise + to + verb, or promise + (that) + clause, or promise + noun',
      },
      {
        title: 'Avoid Structure',
        description: 'Use "avoid" to prevent something from happening. It is followed by a noun or gerund.',
        difficulty: 'Intermediate' as const,
        examples: [
          'I avoid smoking.',
          'She avoids crowded places.',
          'They try to avoid mistakes.',
        ],
        usage: 'Avoid + noun/gerund (not infinitive)',
      },
      {
        title: 'Advise Structure',
        description: 'Use "advise" to give recommendations. It can be followed by a noun, gerund, infinitive, or that-clause.',
        difficulty: 'Intermediate' as const,
        examples: [
          'I advise you to study harder.',
          'She advised leaving early.',
          'He advised that we should go.',
        ],
        usage: 'Advise + object + to + verb, or advise + gerund, or advise + (that) + clause',
      },
      {
        title: 'After Structure',
        description: 'Use "after" as a preposition or conjunction to indicate time sequence.',
        difficulty: 'Beginner' as const,
        examples: [
          'After dinner, we watched TV.',
          'She arrived after I left.',
          'After finishing work, he went home.',
        ],
        usage: 'After + noun/gerund/clause. Can be at the beginning or middle of sentence',
      },
      {
        title: 'Asked Structure',
        description: 'Use "asked" to report questions or requests. It is followed by object + question word or infinitive.',
        difficulty: 'Beginner' as const,
        examples: [
          'She asked me a question.',
          'He asked where I was going.',
          'I asked him to help me.',
        ],
        usage: 'Ask + object + question, or ask + object + to + verb, or ask + question word + clause',
      },
      {
        title: 'Enjoy Structure',
        description: 'Use "enjoy" to express pleasure. It is always followed by a noun or gerund, never infinitive.',
        difficulty: 'Beginner' as const,
        examples: [
          'I enjoy reading books.',
          'She enjoys music.',
          'They enjoy playing football.',
        ],
        usage: 'Enjoy + noun/gerund (not infinitive)',
      },
      {
        title: 'Must Structure',
        description: 'Use "must" to express obligation, necessity, or strong probability. It has no past form.',
        difficulty: 'Beginner' as const,
        examples: [
          'You must study hard.',
          'She must be tired.',
          'I must go now.',
        ],
        usage: 'Must + base verb. Must not = prohibition. For past: had to',
      },
      {
        title: 'As much as Structure',
        description: 'Use "as much as" to compare quantities or express equality in amount.',
        difficulty: 'Intermediate' as const,
        examples: [
          'I love you as much as he does.',
          'She earns as much as her brother.',
          'I don\'t have as much money as you.',
        ],
        usage: 'As much + uncountable noun + as, or verb + as much as',
      },
      {
        title: 'When, While Structure',
        description: 'Use "when" and "while" to talk about time. "When" is for specific times, "while" is for simultaneous actions.',
        difficulty: 'Beginner' as const,
        examples: [
          'When I arrived, she was cooking.',
          'While I was studying, he was sleeping.',
          'I was reading when the phone rang.',
        ],
        usage: 'When + simple past (specific time), While + past continuous (ongoing action)',
      },
      {
        title: 'Find Structure',
        description: 'Use "find" to discover or consider something. It can be followed by object + adjective/noun or that-clause.',
        difficulty: 'Beginner' as const,
        examples: [
          'I find it difficult.',
          'She found the book interesting.',
          'I find that English is hard.',
        ],
        usage: 'Find + object + adjective/noun, or find + (that) + clause',
      },
      {
        title: 'Remember Structure',
        description: 'Use "remember" to recall past events or not forget future actions. It can be followed by gerund or infinitive.',
        difficulty: 'Intermediate' as const,
        examples: [
          'I remember meeting him. (past)',
          'Remember to lock the door. (future)',
          'She remembered that she had an appointment.',
        ],
        usage: 'Remember + gerund (past action), remember + to + verb (future action)',
      },
      {
        title: 'Unless Structure',
        description: 'Use "unless" to mean "if not" or "except if". It introduces a condition that must be met.',
        difficulty: 'Intermediate' as const,
        examples: [
          'I won\'t go unless you come.',
          'Unless it rains, we will have a picnic.',
          'She won\'t help unless you ask.',
        ],
        usage: 'Unless + condition, main clause. Similar to "if not"',
      },
      {
        title: 'Had better Structure',
        description: 'Use "had better" to give strong advice or warnings. It implies negative consequences if not followed.',
        difficulty: 'Intermediate' as const,
        examples: [
          'You had better study hard.',
          'We had better leave now.',
          'She had better not be late.',
        ],
        usage: 'Had better + base verb (no "to"). Negative: had better not + base verb',
      },
      {
        title: 'Despite Structure',
        description: 'Use "despite" to express contrast, similar to "in spite of". It is followed by a noun or gerund.',
        difficulty: 'Intermediate' as const,
        examples: [
          'Despite the rain, we went out.',
          'She succeeded despite difficulties.',
          'Despite being tired, he continued.',
        ],
        usage: 'Despite + noun/gerund, main clause. Similar to "in spite of"',
      },
      {
        title: 'It was not until Structure',
        description: 'Use "it was not until" to emphasize when something finally happened. Often used with inversion.',
        difficulty: 'Advanced' as const,
        examples: [
          'It was not until 2020 that I learned English.',
          'Not until she arrived did I understand.',
          'It wasn\'t until yesterday that I realized.',
        ],
        usage: 'It was not until + time/event + that + clause. Inversion: Not until + time/event + auxiliary + subject + verb',
      },
      {
        title: 'Need Structure',
        description: 'Use "need" to express necessity. It can be a main verb or modal verb, followed by noun, infinitive, or gerund.',
        difficulty: 'Beginner' as const,
        examples: [
          'I need some help.',
          'You need to study harder.',
          'The car needs repairing.',
        ],
        usage: 'Need + noun, need + to + verb, or need + gerund (passive meaning)',
      },
      {
        title: 'Regret Structure',
        description: 'Use "regret" to express sorrow or disappointment. It can be followed by gerund (past) or infinitive (announcement).',
        difficulty: 'Intermediate' as const,
        examples: [
          'I regret not studying harder. (past)',
          'I regret to inform you that... (announcement)',
          'She regrets leaving early.',
        ],
        usage: 'Regret + gerund (past action), regret + to + verb (formal announcement)',
      },
      {
        title: 'Stop Structure',
        description: 'Use "stop" to indicate cessation. It can be followed by gerund (stop doing) or infinitive (stop to do).',
        difficulty: 'Intermediate' as const,
        examples: [
          'I stopped smoking. (quit the habit)',
          'I stopped to smoke. (stopped in order to smoke)',
          'She stopped talking.',
        ],
        usage: 'Stop + gerund (cease the action), stop + to + verb (stop in order to do something)',
      },
    ];

    for (const rule of grammarRules) {
      const result = await this.db.runAsync(
        `INSERT INTO grammar_rules (title, description, descriptionVi, difficulty, examples, usage, usageVi) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [rule.title, rule.description, (rule as any).descriptionVi || null, rule.difficulty, JSON.stringify(rule.examples), rule.usage || null, (rule as any).usageVi || null]
      );
      const ruleId = result.lastInsertRowId;

      // Generate test questions for this rule
      // Check if questions already exist for this rule
      const existingQuestions = await this.db.getAllAsync<{ count: number }>(
        'SELECT COUNT(*) as count FROM grammar_test_questions WHERE ruleId = ?',
        [ruleId]
      );
      
      // Check for duplicates and remove them first
      if (existingQuestions.length > 0 && existingQuestions[0].count > 0) {
        const allQuestions = await this.db.getAllAsync<{ id: number; question: string }>(
          'SELECT id, question FROM grammar_test_questions WHERE ruleId = ?',
          [ruleId]
        );
        
        const seenQuestions = new Map<string, number>();
        const idsToDelete: number[] = [];
        
        for (const q of allQuestions) {
          const normalizedQuestion = q.question.trim().toLowerCase();
          if (seenQuestions.has(normalizedQuestion)) {
            idsToDelete.push(q.id);
          } else {
            seenQuestions.set(normalizedQuestion, q.id);
          }
        }
        
        if (idsToDelete.length > 0) {
          const placeholders = idsToDelete.map(() => '?').join(',');
          await this.db.runAsync(
            `DELETE FROM grammar_test_questions WHERE id IN (${placeholders})`,
            idsToDelete
          );
          console.log(`Removed ${idsToDelete.length} duplicate questions for rule: ${rule.title}`);
        }
        
        // Re-check count after removing duplicates
        const newCount = await this.db.getFirstAsync<{ count: number }>(
          'SELECT COUNT(*) as count FROM grammar_test_questions WHERE ruleId = ?',
          [ruleId]
        );
        
        if (newCount && newCount.count < 100) {
          // Regenerate to get to 100 unique questions
          await this.regenerateGrammarQuestionsForRule(ruleId);
        }
      } else {
        // No questions exist, generate new ones
        const testQuestions = this.generateGrammarTestQuestions(rule, ruleId!);
        
        // Remove duplicates before inserting
        const uniqueQuestions = new Map<string, typeof testQuestions[0]>();
        for (const q of testQuestions) {
          const key = q.question.trim().toLowerCase();
          if (!uniqueQuestions.has(key)) {
            uniqueQuestions.set(key, q);
          }
        }
        
        const finalQuestions = Array.from(uniqueQuestions.values());
        for (const question of finalQuestions) {
          await this.db.runAsync(
            `INSERT INTO grammar_test_questions (ruleId, question, correctAnswer, options, explanation, \`order\`) VALUES (?, ?, ?, ?, ?, ?)`,
            [ruleId, question.question, question.correctAnswer, JSON.stringify(question.options), question.explanation || null, question.order]
          );
        }
        console.log(`Generated ${finalQuestions.length} unique questions for rule: ${rule.title} (${rule.difficulty})`);
      }
    }
  }

  // Helper function to generate multiple question variations
  private generateQuestionVariations(
    baseQuestion: string,
    correctAnswer: string,
    baseOptions: string[],
    explanation: string,
    rule: { title: string; description: string; examples: string[] },
    count: number
  ): { question: string; correctAnswer: string; options: string[]; explanation: string; order: number }[] {
    const variations: { question: string; correctAnswer: string; options: string[]; explanation: string; order: number }[] = [];
    const usedQuestions = new Set<string>();
    
    // Common incorrect options pool
    const commonIncorrectOptions = [
      'Incorrect option 1', 'Incorrect option 2', 'Wrong answer', 'Not correct',
      'Option A', 'Option B', 'Option C', 'Option D',
      'None of the above', 'All of the above', 'Cannot determine'
    ];
    
    // Generate variations
    for (let i = 0; i < count && variations.length < count; i++) {
      // Create variation by changing sentence structure or words
      let question = baseQuestion;
      let answer = correctAnswer;
      const options = [...baseOptions];
      
      // Shuffle options to create variation
      for (let j = options.length - 1; j > 0; j--) {
        const k = Math.floor(Math.random() * (j + 1));
        [options[j], options[k]] = [options[k], options[j]];
      }
      
      // Ensure correct answer is in options
      if (!options.includes(answer)) {
        options[Math.floor(Math.random() * options.length)] = answer;
      }
      
      // Create unique question by adding variation number
      const questionKey = `${question}_${i}`;
      if (!usedQuestions.has(questionKey)) {
        usedQuestions.add(questionKey);
        variations.push({
          question: i === 0 ? question : `${question} (${i + 1})`,
          correctAnswer: answer,
          options: options,
          explanation: explanation,
          order: i + 1,
        });
      }
    }
    
    return variations;
  }

  private generateGrammarTestQuestions(rule: { title: string; description: string; examples: string[] }, ruleId: number): { question: string; correctAnswer: string; options: string[]; explanation?: string; order: number }[] {
    const questions: { question: string; correctAnswer: string; options: string[]; explanation?: string; order: number }[] = [];
    
    // Generate base questions based on rule title
    switch (rule.title) {
      // TENSES
      case 'Present Simple':
        questions.push({
          question: 'Choose the correct form: "She _____ to work every day."',
          correctAnswer: 'goes',
          options: ['go', 'goes', 'going', 'went'],
          explanation: 'Third person singular takes -s or -es',
          order: 1,
        });
        questions.push({
          question: 'Choose the correct form: "They _____ to school by bus."',
          correctAnswer: 'go',
          options: ['go', 'goes', 'going', 'went'],
          explanation: 'Plural subjects use base verb form',
          order: 2,
        });
        questions.push({
          question: 'Choose the correct form: "He _____ coffee every morning."',
          correctAnswer: 'drinks',
          options: ['drink', 'drinks', 'drinking', 'drank'],
          explanation: 'Third person singular takes -s',
          order: 3,
        });
        questions.push({
          question: 'Choose the correct form: "Water _____ at 0°C."',
          correctAnswer: 'freezes',
          options: ['freeze', 'freezes', 'freezing', 'froze'],
          explanation: 'General truths use present simple, third person singular',
          order: 4,
        });
        questions.push({
          question: 'Choose the correct form: "I _____ English on Mondays."',
          correctAnswer: 'study',
          options: ['study', 'studies', 'studying', 'studied'],
          explanation: 'First person uses base verb form',
          order: 5,
        });
        break;
      case 'Present Continuous':
        questions.push({
          question: 'Choose the correct form: "They _____ football now."',
          correctAnswer: 'are playing',
          options: ['play', 'are playing', 'played', 'will play'],
          explanation: 'Present continuous uses am/is/are + verb + ing',
          order: 1,
        });
        questions.push({
          question: 'Choose the correct form: "I _____ for my exam right now."',
          correctAnswer: 'am studying',
          options: ['study', 'studied', 'am studying', 'will study'],
          explanation: 'Present continuous uses am/is/are + verb + ing',
          order: 2,
        });
        questions.push({
          question: 'Choose the correct form: "She _____ a book at the moment."',
          correctAnswer: 'is reading',
          options: ['read', 'reads', 'is reading', 'was reading'],
          explanation: 'Present continuous uses am/is/are + verb + ing',
          order: 3,
        });
        questions.push({
          question: 'Choose the correct form: "We _____ dinner right now."',
          correctAnswer: 'are having',
          options: ['have', 'has', 'are having', 'had'],
          explanation: 'Present continuous uses am/is/are + verb + ing',
          order: 4,
        });
        questions.push({
          question: 'Choose the correct form: "It _____ outside."',
          correctAnswer: 'is raining',
          options: ['rain', 'rains', 'is raining', 'rained'],
          explanation: 'Present continuous uses am/is/are + verb + ing',
          order: 5,
        });
        break;
      case 'Present Perfect':
        questions.push({
          question: 'Choose the correct form: "I _____ here for five years."',
          correctAnswer: 'have lived',
          options: ['live', 'lived', 'have lived', 'am living'],
          explanation: 'Present perfect uses have/has + past participle',
          order: 1,
        });
        questions.push({
          question: 'Choose the correct form: "She _____ to Paris three times."',
          correctAnswer: 'has been',
          options: ['go', 'went', 'has been', 'is going'],
          explanation: 'Present perfect uses have/has + past participle',
          order: 2,
        });
        questions.push({
          question: 'Choose the correct form: "They _____ their homework already."',
          correctAnswer: 'have finished',
          options: ['finish', 'finished', 'have finished', 'are finishing'],
          explanation: 'Present perfect uses have/has + past participle',
          order: 3,
        });
        questions.push({
          question: 'Choose the correct form: "I _____ never _____ sushi before."',
          correctAnswer: 'have, eaten',
          options: ['have, eaten', 'has, eaten', 'had, eaten', 'am, eating'],
          explanation: 'Present perfect uses have/has + past participle',
          order: 4,
        });
        questions.push({
          question: 'Choose the correct form: "He _____ just _____ the door."',
          correctAnswer: 'has, closed',
          options: ['close', 'closed', 'has, closed', 'is, closing'],
          explanation: 'Present perfect uses have/has + past participle',
          order: 5,
        });
        break;
      case 'Present Perfect Continuous':
        questions.push({
          question: 'Choose the correct form: "I _____ for three hours."',
          correctAnswer: 'have been studying',
          options: ['study', 'studied', 'have studied', 'have been studying'],
          explanation: 'Present perfect continuous uses have/has + been + verb + ing',
          order: 1,
        });
        break;
      case 'Past Simple':
        questions.push({
          question: 'Choose the correct form: "I _____ to the store yesterday."',
          correctAnswer: 'went',
          options: ['go', 'goes', 'went', 'going'],
          explanation: 'Past simple uses past tense verb',
          order: 1,
        });
        break;
      case 'Past Continuous':
        questions.push({
          question: 'Choose the correct form: "I _____ when you called."',
          correctAnswer: 'was studying',
          options: ['study', 'studied', 'was studying', 'am studying'],
          explanation: 'Past continuous uses was/were + verb + ing',
          order: 1,
        });
        break;
      case 'Past Perfect':
        questions.push({
          question: 'Choose the correct form: "I _____ dinner when she arrived."',
          correctAnswer: 'had finished',
          options: ['finish', 'finished', 'have finished', 'had finished'],
          explanation: 'Past perfect uses had + past participle',
          order: 1,
        });
        break;
      case 'Past Perfect Continuous':
        questions.push({
          question: 'Choose the correct form: "I _____ for two hours when she arrived."',
          correctAnswer: 'had been studying',
          options: ['study', 'studied', 'had studied', 'had been studying'],
          explanation: 'Past perfect continuous uses had + been + verb + ing',
          order: 1,
        });
        break;
      case 'Future with Will':
        questions.push({
          question: 'Choose the correct form: "I _____ help you tomorrow."',
          correctAnswer: 'will',
          options: ['am', 'will', 'going', 'would'],
          explanation: 'Future with will uses will + base verb',
          order: 1,
        });
        break;
      case 'Future with Going to':
        questions.push({
          question: 'Choose the correct form: "I _____ study English next year."',
          correctAnswer: 'am going to',
          options: ['will', 'am going to', 'going', 'would'],
          explanation: 'Future with going to uses am/is/are + going to + base verb',
          order: 1,
        });
        break;
      case 'Future Continuous':
        questions.push({
          question: 'Choose the correct form: "I _____ at 8 PM tomorrow."',
          correctAnswer: 'will be studying',
          options: ['study', 'will study', 'will be studying', 'am studying'],
          explanation: 'Future continuous uses will + be + verb + ing',
          order: 1,
        });
        break;
      case 'Future Perfect':
        questions.push({
          question: 'Choose the correct form: "I _____ my homework by 8 PM."',
          correctAnswer: 'will have finished',
          options: ['finish', 'will finish', 'will have finished', 'have finished'],
          explanation: 'Future perfect uses will + have + past participle',
          order: 1,
        });
        break;
      // PARTS OF SPEECH
      case 'Pronouns (Đại từ)':
        questions.push({
          question: 'Choose the correct pronoun: "This is my book. _____ is mine."',
          correctAnswer: 'It',
          options: ['He', 'She', 'It', 'They'],
          explanation: 'Use "it" to refer to a thing (book)',
          order: 1,
        });
        break;
      case 'Nouns (Danh từ)':
        questions.push({
          question: 'Which is correct?',
          correctAnswer: 'I have two books.',
          options: ['I have two book.', 'I have two books.', 'I have two bookes.', 'I have two book\'s.'],
          explanation: 'Countable nouns have plural forms',
          order: 1,
        });
        break;
      case 'Adjectives (Tính từ)':
        questions.push({
          question: 'Choose the correct form: "She is _____ than me."',
          correctAnswer: 'taller',
          options: ['tall', 'taller', 'tallest', 'more tall'],
          explanation: 'Comparative form uses -er for short adjectives',
          order: 1,
        });
        break;
      case 'Adverbs (Trạng từ)':
        questions.push({
          question: 'Choose the correct form: "She speaks English _____."',
          correctAnswer: 'fluently',
          options: ['fluent', 'fluently', 'fluenter', 'most fluent'],
          explanation: 'Adverbs often end in -ly',
          order: 1,
        });
        break;
      case 'Quantifiers (Lượng từ)':
        questions.push({
          question: 'Choose the correct quantifier: "I have _____ books."',
          correctAnswer: 'many',
          options: ['much', 'many', 'little', 'fewer'],
          explanation: 'Use "many" with countable nouns',
          order: 1,
        });
        break;
      case 'Prepositions (Giới từ)':
        questions.push({
          question: 'Choose the correct preposition: "The book is _____ the table."',
          correctAnswer: 'on',
          options: ['in', 'on', 'at', 'by'],
          explanation: 'Use "on" for surfaces',
          order: 1,
        });
        break;
      case 'Articles (Mạo từ)':
        questions.push({
          question: 'Choose the correct article: "I need _____ pen."',
          correctAnswer: 'a',
          options: ['a', 'an', 'the', 'no article'],
          explanation: 'Use "a" before singular countable nouns (first mention)',
          order: 1,
        });
        questions.push({
          question: 'Choose the correct article: "I need _____ pen. _____ pen is on the table."',
          correctAnswer: 'a, The',
          options: ['a, The', 'an, The', 'the, The', 'a, A'],
          explanation: 'Use "a" for first mention, "the" for specific reference',
          order: 2,
        });
        questions.push({
          question: 'Choose the correct article: "She is _____ honest person."',
          correctAnswer: 'an',
          options: ['a', 'an', 'the', 'no article'],
          explanation: 'Use "an" before words starting with vowel sounds',
          order: 3,
        });
        questions.push({
          question: 'Choose the correct article: "_____ sun rises in the east."',
          correctAnswer: 'The',
          options: ['A', 'An', 'The', 'No article'],
          explanation: 'Use "the" for unique things (sun, moon, earth)',
          order: 4,
        });
        questions.push({
          question: 'Choose the correct article: "I love _____ music."',
          correctAnswer: 'no article',
          options: ['a', 'an', 'the', 'no article'],
          explanation: 'No article with uncountable nouns in general sense',
          order: 5,
        });
        break;
      case 'Conjunctions (Liên từ)':
        questions.push({
          question: 'Choose the correct conjunction: "I like coffee _____ tea."',
          correctAnswer: 'and',
          options: ['and', 'but', 'or', 'so'],
          explanation: 'Use "and" to connect similar ideas',
          order: 1,
        });
        break;
      // SENTENCE STRUCTURES
      case 'Comparative Sentences (Câu so sánh)':
        questions.push({
          question: 'Choose the correct form: "She is _____ than me."',
          correctAnswer: 'more intelligent',
          options: ['intelligent', 'more intelligent', 'most intelligent', 'intelligenter'],
          explanation: 'Use "more" with long adjectives in comparative form',
          order: 1,
        });
        break;
      case 'Conditional Sentences (Câu điều kiện)':
        questions.push({
          question: 'Choose the correct form: "If it rains, I _____ stay home."',
          correctAnswer: 'will',
          options: ['will', 'would', 'would have', 'am'],
          explanation: 'Type 1 conditional: If + present, will + base verb',
          order: 1,
        });
        break;
      case 'Wish Clauses (Câu ước với wish)':
        questions.push({
          question: 'Choose the correct form: "I wish I _____ rich."',
          correctAnswer: 'were',
          options: ['am', 'was', 'were', 'will be'],
          explanation: 'Wish for present uses past tense (were for all subjects)',
          order: 1,
        });
        break;
      case 'Active and Passive Voice (Câu chủ động/bị động)':
        questions.push({
          question: 'Choose the correct passive form: "The book _____ by Shakespeare."',
          correctAnswer: 'was written',
          options: ['wrote', 'was written', 'is writing', 'has written'],
          explanation: 'Passive voice uses be + past participle',
          order: 1,
        });
        break;
      case 'Subjunctive Mood (Câu giả định)':
        questions.push({
          question: 'Choose the correct form: "I suggest that he _____ present."',
          correctAnswer: 'be',
          options: ['is', 'was', 'be', 'will be'],
          explanation: 'Subjunctive uses base form of verb',
          order: 1,
        });
        break;
      case 'Imperative Sentences (Câu mệnh lệnh)':
        questions.push({
          question: 'Which is correct?',
          correctAnswer: 'Close the door, please.',
          options: ['You close the door.', 'Close the door, please.', 'Closing the door.', 'To close the door.'],
          explanation: 'Imperative uses base verb without subject',
          order: 1,
        });
        break;
      case 'Direct and Indirect Speech (Câu trực tiếp, câu gián tiếp)':
        questions.push({
          question: 'Choose the correct indirect speech: "She said, \'I am tired.\'"',
          correctAnswer: 'She said that she was tired.',
          options: ['She said that she is tired.', 'She said that she was tired.', 'She said that she will be tired.', 'She said that she tired.'],
          explanation: 'Indirect speech changes present to past tense',
          order: 1,
        });
        break;
      case 'Relative Clauses (Mệnh đề quan hệ)':
        questions.push({
          question: 'Choose the correct relative pronoun: "The man _____ lives next door is a doctor."',
          correctAnswer: 'who',
          options: ['who', 'which', 'where', 'whose'],
          explanation: 'Use "who" for people',
          order: 1,
        });
        break;
      // QUESTION TYPES
      case 'Wh-words (Các từ để hỏi)':
        questions.push({
          question: 'Choose the correct wh-word: "_____ is your name?"',
          correctAnswer: 'What',
          options: ['What', 'Who', 'Where', 'When'],
          explanation: 'Use "what" to ask about things',
          order: 1,
        });
        break;
      case 'Wh-questions (Câu hỏi dùng từ để hỏi)':
        questions.push({
          question: 'Choose the correct form: "_____ do you live?"',
          correctAnswer: 'Where',
          options: ['Where', 'What', 'Who', 'When'],
          explanation: 'Use "where" to ask about places',
          order: 1,
        });
        break;
      case 'Yes/No Questions':
        questions.push({
          question: 'Choose the correct form: "_____ you like coffee?"',
          correctAnswer: 'Do',
          options: ['Do', 'Does', 'Did', 'Will'],
          explanation: 'Yes/No questions start with auxiliary verbs',
          order: 1,
        });
        break;
      case 'Choice Questions (Câu hỏi lựa chọn)':
        questions.push({
          question: 'Choose the correct form: "Do you want coffee _____ tea?"',
          correctAnswer: 'or',
          options: ['and', 'or', 'but', 'so'],
          explanation: 'Choice questions use "or" to connect options',
          order: 1,
        });
        break;
      case 'Tag Questions (Câu hỏi đuôi)':
        questions.push({
          question: 'Choose the correct tag: "You like coffee, _____?"',
          correctAnswer: 'don\'t you',
          options: ['do you', 'don\'t you', 'are you', 'aren\'t you'],
          explanation: 'Positive statement uses negative tag',
          order: 1,
        });
        break;
      // GRAMMAR STRUCTURES
      case 'Enough Structure':
        questions.push({
          question: 'Choose the correct form: "She is old _____ to drive."',
          correctAnswer: 'enough',
          options: ['enough', 'too', 'very', 'so'],
          explanation: 'Enough comes after adjectives/adverbs',
          order: 1,
        });
        break;
      case 'Suggest Structure':
        questions.push({
          question: 'Choose the correct form: "I suggest _____ to the park."',
          correctAnswer: 'going',
          options: ['go', 'going', 'to go', 'went'],
          explanation: 'Suggest is followed by gerund or that-clause',
          order: 1,
        });
        break;
      case 'Hope Structure':
        questions.push({
          question: 'Choose the correct form: "I hope _____ you soon."',
          correctAnswer: 'to see',
          options: ['see', 'seeing', 'to see', 'saw'],
          explanation: 'Hope can be followed by to + verb or that-clause',
          order: 1,
        });
        break;
      case 'Used to Structure':
        questions.push({
          question: 'Choose the correct form: "I _____ smoke, but I quit."',
          correctAnswer: 'used to',
          options: ['use to', 'used to', 'am used to', 'get used to'],
          explanation: 'Used to expresses past habits',
          order: 1,
        });
        break;
      case 'Mind Structure':
        questions.push({
          question: 'Choose the correct form: "Do you mind _____ the window?"',
          correctAnswer: 'opening',
          options: ['open', 'opening', 'to open', 'opened'],
          explanation: 'Mind is followed by gerund',
          order: 1,
        });
        break;
      case 'Would you like Structure':
        questions.push({
          question: 'Choose the correct form: "_____ some coffee?"',
          correctAnswer: 'Would you like',
          options: ['Do you like', 'Would you like', 'Will you like', 'Are you like'],
          explanation: 'Would you like is more polite than do you want',
          order: 1,
        });
        break;
      case 'As if and As though':
        questions.push({
          question: 'Choose the correct form: "She looks as if she _____ tired."',
          correctAnswer: 'were',
          options: ['is', 'was', 'were', 'will be'],
          explanation: 'As if with unreal situations uses past tense (were)',
          order: 1,
        });
        break;
      case 'Although Structure':
        questions.push({
          question: 'Choose the correct form: "_____ it was raining, we went out."',
          correctAnswer: 'Although',
          options: ['Although', 'Because', 'So', 'But'],
          explanation: 'Although introduces a contrast',
          order: 1,
        });
        break;
      case 'In spite of Structure':
        questions.push({
          question: 'Choose the correct form: "_____ the rain, we went out."',
          correctAnswer: 'In spite of',
          options: ['In spite of', 'Because of', 'Although', 'Despite of'],
          explanation: 'In spite of is followed by noun/gerund',
          order: 1,
        });
        break;
      case 'Because of Structure':
        questions.push({
          question: 'Choose the correct form: "We stayed home _____ the rain."',
          correctAnswer: 'because of',
          options: ['because', 'because of', 'although', 'in spite of'],
          explanation: 'Because of is followed by noun/gerund',
          order: 1,
        });
        break;
      case 'So, Such, Too Structure':
        questions.push({
          question: 'Choose the correct form: "She is _____ beautiful."',
          correctAnswer: 'so',
          options: ['so', 'such', 'too', 'very'],
          explanation: 'So + adjective/adverb',
          order: 1,
        });
        break;
      case 'As Well as Structure':
        questions.push({
          question: 'Choose the correct form: "She speaks English _____ French."',
          correctAnswer: 'as well as',
          options: ['as well as', 'as well', 'well as', 'as good as'],
          explanation: 'As well as means "and"',
          order: 1,
        });
        break;
      case 'Not Only... But Also Structure':
        questions.push({
          question: 'Choose the correct form: "She _____ sings but also dances."',
          correctAnswer: 'not only',
          options: ['not only', 'only not', 'not just', 'just not'],
          explanation: 'Not only... but also emphasizes both actions',
          order: 1,
        });
        break;
      case 'Would rather Structure':
        questions.push({
          question: 'Choose the correct form: "I would rather _____ home."',
          correctAnswer: 'stay',
          options: ['stay', 'staying', 'to stay', 'stayed'],
          explanation: 'Would rather is followed by base verb',
          order: 1,
        });
        break;
      case 'Prefer Structure':
        questions.push({
          question: 'Choose the correct form: "I prefer coffee _____ tea."',
          correctAnswer: 'to',
          options: ['to', 'than', 'over', 'from'],
          explanation: 'Prefer + noun + to + noun',
          order: 1,
        });
        break;
      case 'Refuse Structure':
        questions.push({
          question: 'Choose the correct form: "He refused _____ help me."',
          correctAnswer: 'to',
          options: ['to', 'helping', 'help', 'helped'],
          explanation: 'Refuse is followed by to + verb',
          order: 1,
        });
        break;
      case 'Let Structure':
        questions.push({
          question: 'Choose the correct form: "Let me _____ you."',
          correctAnswer: 'help',
          options: ['help', 'helping', 'to help', 'helped'],
          explanation: 'Let is followed by object + base verb (no "to")',
          order: 1,
        });
        break;
      case 'Let\'s Structure':
        questions.push({
          question: 'Choose the correct form: "_____ go to the park."',
          correctAnswer: 'Let\'s',
          options: ['Let\'s', 'Let us', 'Let we', 'Let our'],
          explanation: 'Let\'s is used for suggestions',
          order: 1,
        });
        break;
      case 'Difficult Structure':
        questions.push({
          question: 'Choose the correct form: "It is difficult _____ English."',
          correctAnswer: 'to learn',
          options: ['learn', 'learning', 'to learn', 'learned'],
          explanation: 'It is difficult + to + verb',
          order: 1,
        });
        break;
      case 'Promise Structure':
        questions.push({
          question: 'Choose the correct form: "I promise _____ help you."',
          correctAnswer: 'to',
          options: ['to', 'helping', 'help', 'helped'],
          explanation: 'Promise is followed by to + verb',
          order: 1,
        });
        break;
      case 'Avoid Structure':
        questions.push({
          question: 'Choose the correct form: "I avoid _____."',
          correctAnswer: 'smoking',
          options: ['smoke', 'smoking', 'to smoke', 'smoked'],
          explanation: 'Avoid is followed by gerund',
          order: 1,
        });
        break;
      case 'Advise Structure':
        questions.push({
          question: 'Choose the correct form: "I advise you _____ harder."',
          correctAnswer: 'to study',
          options: ['study', 'studying', 'to study', 'studied'],
          explanation: 'Advise + object + to + verb',
          order: 1,
        });
        break;
      case 'After Structure':
        questions.push({
          question: 'Choose the correct form: "_____ dinner, we watched TV."',
          correctAnswer: 'After',
          options: ['After', 'Before', 'During', 'While'],
          explanation: 'After indicates time sequence',
          order: 1,
        });
        break;
      case 'Asked Structure':
        questions.push({
          question: 'Choose the correct form: "I asked him _____ me."',
          correctAnswer: 'to help',
          options: ['help', 'helping', 'to help', 'helped'],
          explanation: 'Ask + object + to + verb',
          order: 1,
        });
        break;
      case 'Enjoy Structure':
        questions.push({
          question: 'Choose the correct form: "I enjoy _____ books."',
          correctAnswer: 'reading',
          options: ['read', 'reading', 'to read', 'reads'],
          explanation: 'Enjoy is always followed by gerund',
          order: 1,
        });
        break;
      case 'Must Structure':
        questions.push({
          question: 'Choose the correct form: "You _____ study hard."',
          correctAnswer: 'must',
          options: ['must', 'must to', 'musted', 'musting'],
          explanation: 'Must + base verb (no "to")',
          order: 1,
        });
        break;
      case 'As much as Structure':
        questions.push({
          question: 'Choose the correct form: "I love you _____ he does."',
          correctAnswer: 'as much as',
          options: ['as much as', 'as many as', 'much as', 'as much'],
          explanation: 'As much as compares quantities',
          order: 1,
        });
        break;
      case 'When, While Structure':
        questions.push({
          question: 'Choose the correct form: "_____ I was studying, he was sleeping."',
          correctAnswer: 'While',
          options: ['When', 'While', 'During', 'After'],
          explanation: 'While is used for simultaneous ongoing actions',
          order: 1,
        });
        break;
      case 'Find Structure':
        questions.push({
          question: 'Choose the correct form: "I find it _____."',
          correctAnswer: 'difficult',
          options: ['difficult', 'difficulty', 'difficultly', 'difficulted'],
          explanation: 'Find + object + adjective',
          order: 1,
        });
        break;
      case 'Remember Structure':
        questions.push({
          question: 'Choose the correct form: "Remember _____ the door."',
          correctAnswer: 'to lock',
          options: ['lock', 'locking', 'to lock', 'locked'],
          explanation: 'Remember + to + verb (future action)',
          order: 1,
        });
        break;
      case 'Unless Structure':
        questions.push({
          question: 'Choose the correct form: "I won\'t go _____ you come."',
          correctAnswer: 'unless',
          options: ['unless', 'if', 'because', 'although'],
          explanation: 'Unless means "if not"',
          order: 1,
        });
        break;
      case 'Had better Structure':
        questions.push({
          question: 'Choose the correct form: "You _____ study hard."',
          correctAnswer: 'had better',
          options: ['had better', 'have better', 'better', 'should better'],
          explanation: 'Had better + base verb (strong advice)',
          order: 1,
        });
        break;
      case 'Despite Structure':
        questions.push({
          question: 'Choose the correct form: "_____ the rain, we went out."',
          correctAnswer: 'Despite',
          options: ['Despite', 'Because', 'Although', 'In spite'],
          explanation: 'Despite is followed by noun/gerund',
          order: 1,
        });
        break;
      case 'It was not until Structure':
        questions.push({
          question: 'Choose the correct form: "It was not until 2020 _____ I learned English."',
          correctAnswer: 'that',
          options: ['that', 'when', 'which', 'where'],
          explanation: 'It was not until + time + that + clause',
          order: 1,
        });
        break;
      case 'Need Structure':
        questions.push({
          question: 'Choose the correct form: "You need _____ harder."',
          correctAnswer: 'to study',
          options: ['study', 'studying', 'to study', 'studied'],
          explanation: 'Need + to + verb',
          order: 1,
        });
        break;
      case 'Regret Structure':
        questions.push({
          question: 'Choose the correct form: "I regret _____ harder."',
          correctAnswer: 'not studying',
          options: ['not study', 'not studying', 'not to study', 'not studied'],
          explanation: 'Regret + gerund (past action)',
          order: 1,
        });
        break;
      case 'Stop Structure':
        questions.push({
          question: 'Choose the correct form: "I stopped _____."',
          correctAnswer: 'smoking',
          options: ['smoke', 'smoking', 'to smoke', 'smoked'],
          explanation: 'Stop + gerund (cease the action)',
          order: 1,
        });
        break;
      default:
        // Generic question for any unmatched rule
        questions.push({
          question: `Which sentence correctly uses ${rule.title}?`,
          correctAnswer: rule.examples[0],
          options: [rule.examples[0], rule.examples[1] || 'Example 2', 'Incorrect option 1', 'Incorrect option 2'],
          explanation: rule.description,
          order: 1,
        });
        break;
    }
    
    // Generate additional questions to reach 100 questions per rule
    const targetQuestions = 100;
    const baseQuestions = questions.length;
    const variationsNeeded = targetQuestions - baseQuestions;
    
    // Pool of subjects, verbs, objects, and contexts for generating diverse questions
    const subjects = ['I', 'You', 'He', 'She', 'It', 'We', 'They', 'The student', 'The teacher', 'My friend', 'Her brother', 'The cat', 'The dog', 'People', 'Students', 'Teachers'];
    const verbs = ['go', 'come', 'study', 'work', 'play', 'read', 'write', 'speak', 'listen', 'watch', 'eat', 'drink', 'sleep', 'wake', 'run', 'walk', 'think', 'know', 'understand', 'learn', 'teach', 'help', 'make', 'do', 'have', 'get', 'take', 'give', 'see', 'look', 'find', 'buy', 'sell', 'meet', 'call', 'visit', 'travel', 'live', 'stay', 'leave', 'arrive', 'start', 'finish', 'begin', 'end', 'open', 'close', 'turn', 'move', 'stop', 'continue'];
    const objects = ['English', 'the book', 'homework', 'a letter', 'coffee', 'tea', 'lunch', 'dinner', 'the car', 'the bus', 'the train', 'the plane', 'the phone', 'the computer', 'the TV', 'music', 'a movie', 'a song', 'a game', 'sports', 'football', 'basketball', 'tennis', 'the store', 'the school', 'the office', 'the park', 'the beach', 'the library', 'the restaurant'];
    const timeExpressions = ['every day', 'every morning', 'every evening', 'every week', 'every month', 'every year', 'now', 'right now', 'at the moment', 'today', 'yesterday', 'tomorrow', 'next week', 'last week', 'this week', 'always', 'usually', 'often', 'sometimes', 'rarely', 'never', 'already', 'yet', 'just', 'still', 'for two hours', 'since 2020', 'at 8 PM', 'in the morning', 'in the afternoon', 'in the evening'];
    
    // Generate unique questions - track by content, not just question text
    const usedQuestionKeys = new Set<string>();
    const usedContentKeys = new Set<string>(); // Track subject+verb+time combinations
    
    // Helper to generate a unique question
    const generateUniqueQuestion = (index: number): { question: string; correctAnswer: string; options: string[] } | null => {
      // Create question based on rule title patterns
      let question = '';
      let correctAnswer = '';
      const options: string[] = [];
      
      // Generate based on rule title
      const ruleTitleLower = rule.title.toLowerCase();
      
      if (ruleTitleLower.includes('present simple')) {
        // Use combination of index with different multipliers to ensure maximum variety
        // Try different combinations until we find a unique one
        let subjectIndex, verbIndex, timeIndex, subject, verb, timeExpr;
        let contentKey = '';
        let attempts = 0;
        const maxAttempts = 100;
        
        do {
          // Use different prime numbers and index combinations to maximize variety
          subjectIndex = ((index * 7 + attempts * 17) % subjects.length);
          verbIndex = ((index * 11 + attempts * 19) % verbs.length);
          timeIndex = ((index * 13 + attempts * 23) % timeExpressions.length);
          subject = subjects[subjectIndex];
          verb = verbs[verbIndex];
          timeExpr = timeExpressions[timeIndex];
          contentKey = `${subject.toLowerCase()}_${verb.toLowerCase()}_${timeExpr.toLowerCase()}`;
          attempts++;
        } while (usedContentKeys.has(contentKey) && attempts < maxAttempts);
        
        if (attempts >= maxAttempts) {
          return null; // Couldn't find unique combination
        }
        
        usedContentKeys.add(contentKey);
        
        const isThirdPerson = ['he', 'she', 'it', 'the student', 'the teacher', 'my friend', 'her brother', 'the cat', 'the dog'].includes(subject.toLowerCase());
        const verbForm = isThirdPerson ? (verb.endsWith('y') ? verb.slice(0, -1) + 'ies' : verb.endsWith('s') || verb.endsWith('sh') || verb.endsWith('ch') || verb.endsWith('x') || verb.endsWith('o') ? verb + 'es' : verb + 's') : verb;
        
        // Create unique question by varying the sentence structure
        const sentenceVariations = [
          `Choose the correct form: "${subject} _____ ${timeExpr}."`,
          `Select the correct form: "${subject} _____ ${timeExpr}."`,
          `Which form is correct: "${subject} _____ ${timeExpr}."`,
          `Pick the right form: "${subject} _____ ${timeExpr}."`,
          `What is the correct form: "${subject} _____ ${timeExpr}."`,
        ];
        const variationIndex = (index + attempts) % sentenceVariations.length;
        question = sentenceVariations[variationIndex];
        correctAnswer = verbForm;
        
        // Create incorrect options with variations - use different verbs for wrong options
        const wrongVerb1 = verbs[(verbIndex + 1) % verbs.length];
        const wrongVerb2 = verbs[(verbIndex + 2) % verbs.length];
        
        const wrongOptions = [
          verb, // base form (wrong for 3rd person)
          verb + 'ing', // continuous form
          verb + 'ed', // past form
          'will ' + verb, // future form
          'have ' + verb + 'ed', // perfect form
          wrongVerb1, // different verb
          wrongVerb2 + (isThirdPerson ? 's' : ''), // different verb with correct form
        ];
        options.push(verbForm); // correct
        // Add 3 wrong options, ensuring variety and no duplicates
        const usedWrongOptions = new Set<string>();
        usedWrongOptions.add(verbForm);
        for (let i = 0; i < 10 && options.length < 4; i++) {
          const wrongOption = wrongOptions[(index + i) % wrongOptions.length];
          if (!usedWrongOptions.has(wrongOption)) {
            options.push(wrongOption);
            usedWrongOptions.add(wrongOption);
          }
        }
        // Fill remaining slots if needed
        let fillerIndex = 1;
        while (options.length < 4) {
          const filler = `Incorrect option ${fillerIndex}`;
          if (!usedWrongOptions.has(filler)) {
            options.push(filler);
            usedWrongOptions.add(filler);
          }
          fillerIndex++;
        }
      } else if (ruleTitleLower.includes('present continuous')) {
        let subjectIndex, verbIndex, timeIndex, subject, verb, timeExpr;
        let contentKey = '';
        let attempts = 0;
        const maxAttempts = 100;
        
        do {
          subjectIndex = ((index * 7 + attempts * 17) % subjects.length);
          verbIndex = ((index * 11 + attempts * 19) % verbs.length);
          timeIndex = ((index * 13 + attempts * 23) % timeExpressions.length);
          subject = subjects[subjectIndex];
          verb = verbs[verbIndex];
          timeExpr = timeExpressions[timeIndex];
          contentKey = `cont_${subject.toLowerCase()}_${verb.toLowerCase()}_${timeExpr.toLowerCase()}`;
          attempts++;
        } while (usedContentKeys.has(contentKey) && attempts < maxAttempts);
        
        if (attempts >= maxAttempts) {
          return null;
        }
        
        usedContentKeys.add(contentKey);
        
        const beForm = ['I'].includes(subject) ? 'am' : ['He', 'She', 'It', 'The student', 'The teacher', 'My friend', 'Her brother', 'The cat', 'The dog'].includes(subject) ? 'is' : 'are';
        const verbForm = beForm + ' ' + (verb.endsWith('e') ? verb.slice(0, -1) + 'ing' : verb + 'ing');
        
        const sentenceVariations = [
          `Choose the correct form: "${subject} _____ ${timeExpr}."`,
          `Select the correct form: "${subject} _____ ${timeExpr}."`,
          `Which form is correct: "${subject} _____ ${timeExpr}."`,
        ];
        question = sentenceVariations[(index + attempts) % sentenceVariations.length];
        correctAnswer = verbForm;
        
        const wrongVerb1 = verbs[(verbIndex + 1) % verbs.length];
        const wrongOptions = [
          verb, // base form
          verb + 'ed', // past form
          'will ' + verb, // future form
          beForm + ' ' + wrongVerb1 + (wrongVerb1.endsWith('e') ? wrongVerb1.slice(0, -1) + 'ing' : wrongVerb1 + 'ing'), // different verb continuous
        ];
        options.push(verbForm); // correct
        for (let i = 0; i < 3 && i < wrongOptions.length; i++) {
          if (!options.includes(wrongOptions[i])) {
            options.push(wrongOptions[i]);
          }
        }
        while (options.length < 4) {
          options.push(`Incorrect option ${options.length}`);
        }
      } else if (ruleTitleLower.includes('present perfect')) {
        let subjectIndex, verbIndex, timeIndex, subject, verb, timeExpr;
        let contentKey = '';
        let attempts = 0;
        const maxAttempts = 100;
        
        do {
          subjectIndex = ((index * 7 + attempts * 17) % subjects.length);
          verbIndex = ((index * 11 + attempts * 19) % verbs.length);
          timeIndex = ((index * 13 + attempts * 23) % timeExpressions.length);
          subject = subjects[subjectIndex];
          verb = verbs[verbIndex];
          timeExpr = timeExpressions[timeIndex];
          contentKey = `perf_${subject.toLowerCase()}_${verb.toLowerCase()}_${timeExpr.toLowerCase()}`;
          attempts++;
        } while (usedContentKeys.has(contentKey) && attempts < maxAttempts);
        
        if (attempts >= maxAttempts) {
          return null;
        }
        
        usedContentKeys.add(contentKey);
        
        const haveForm = ['I', 'You', 'We', 'They', 'People', 'Students', 'Teachers'].includes(subject) ? 'have' : 'has';
        const pastParticiple = verb + 'ed'; // simplified
        const verbForm = haveForm + ' ' + pastParticiple;
        
        const sentenceVariations = [
          `Choose the correct form: "${subject} _____ ${timeExpr}."`,
          `Select the correct form: "${subject} _____ ${timeExpr}."`,
          `Which form is correct: "${subject} _____ ${timeExpr}."`,
        ];
        question = sentenceVariations[(index + attempts) % sentenceVariations.length];
        correctAnswer = verbForm;
        
        const wrongVerb1 = verbs[(verbIndex + 1) % verbs.length];
        const wrongOptions = [
          verb, // base form
          verb + 'ed', // past simple
          'is ' + verb + 'ing', // continuous
          haveForm + ' ' + wrongVerb1 + 'ed', // different verb perfect
        ];
        options.push(verbForm); // correct
        for (let i = 0; i < 3 && i < wrongOptions.length; i++) {
          if (!options.includes(wrongOptions[i])) {
            options.push(wrongOptions[i]);
          }
        }
        while (options.length < 4) {
          options.push(`Incorrect option ${options.length}`);
        }
      } else {
        // Generic question generation for other rules with variations
        let exampleIndex, currentExample, contentKey;
        let attempts = 0;
        const maxAttempts = 100;
        
        do {
          exampleIndex = ((index * 7 + attempts * 17) % rule.examples.length);
          currentExample = rule.examples[exampleIndex] || rule.examples[0];
          contentKey = `gen_${rule.title.toLowerCase()}_${exampleIndex}_${index + attempts}`;
          attempts++;
        } while (usedContentKeys.has(contentKey) && attempts < maxAttempts);
        
        if (attempts >= maxAttempts) {
          return null;
        }
        
        usedContentKeys.add(contentKey);
        
        const questionTemplates = [
          `Which sentence correctly uses ${rule.title}?`,
          `Choose the correct form for ${rule.title}:`,
          `Select the sentence that demonstrates ${rule.title}:`,
          `Which option correctly applies ${rule.title}?`,
          `What is the correct form for ${rule.title}?`,
        ];
        question = `${questionTemplates[(index + attempts) % questionTemplates.length]} (${index + attempts})`;
        correctAnswer = currentExample;
        
        const otherExamples = rule.examples.filter((_, idx) => idx !== exampleIndex);
        options.push(currentExample);
        if (otherExamples.length > 0) options.push(otherExamples[0]);
        if (otherExamples.length > 1) options.push(otherExamples[1]);
        while (options.length < 4) {
          const filler = `Incorrect option ${options.length}`;
          if (!options.includes(filler)) {
            options.push(filler);
          } else {
            options.push(`Incorrect option ${options.length + 10}`);
          }
        }
      }
      
      // Create unique key based on question text (normalized)
      const questionKey = question.trim().toLowerCase();
      if (usedQuestionKeys.has(questionKey)) {
        return null; // Skip duplicate
      }
      usedQuestionKeys.add(questionKey);
      
      // Shuffle options
      const shuffled = [...options];
      for (let j = shuffled.length - 1; j > 0; j--) {
        const k = Math.floor(Math.random() * (j + 1));
        [shuffled[j], shuffled[k]] = [shuffled[k], shuffled[j]];
      }
      
      // Ensure correct answer is in options
      if (!shuffled.includes(correctAnswer)) {
        shuffled[Math.floor(Math.random() * shuffled.length)] = correctAnswer;
      }
      
      return { question, correctAnswer, options: shuffled.slice(0, 4) };
    };
    
    // Generate variations - try different starting indices to maximize variety
    let generated = 0;
    let attempts = 0;
    const maxAttempts = variationsNeeded * 20; // Increase attempts significantly
    
    while (generated < variationsNeeded && attempts < maxAttempts) {
      // Use different starting points and multipliers to ensure variety
      const variationIndex = baseQuestions + generated + (attempts * 31); // Use prime number multiplier
      const uniqueQuestion = generateUniqueQuestion(variationIndex);
      if (uniqueQuestion) {
        questions.push({
          question: uniqueQuestion.question,
          correctAnswer: uniqueQuestion.correctAnswer,
          options: uniqueQuestion.options,
          explanation: rule.description,
          order: baseQuestions + generated + 1,
        });
        generated++;
      }
      attempts++;
    }
    
    // If still not enough, fill with example-based questions with variations
    if (questions.length < targetQuestions) {
      const remaining = targetQuestions - questions.length;
      let fillAttempts = 0;
      const maxFillAttempts = remaining * 10;
      
      for (let i = 0; i < remaining && fillAttempts < maxFillAttempts; fillAttempts++) {
        const exampleIndex = ((baseQuestions + generated + i + fillAttempts) * 7) % rule.examples.length;
        const currentExample = rule.examples[exampleIndex] || rule.examples[0];
        const otherExamples = rule.examples.filter((_, idx) => idx !== exampleIndex);
        
        // Create unique question templates with variations
        const questionTemplates = [
          `Which sentence correctly uses ${rule.title}?`,
          `Choose the correct form for ${rule.title}:`,
          `Select the sentence that demonstrates ${rule.title}:`,
          `Which option correctly applies ${rule.title}?`,
          `What is the correct form for ${rule.title}?`,
        ];
        
        // Create unique question by adding unique identifier
        const uniqueId = baseQuestions + generated + i + fillAttempts;
        const questionText = `${questionTemplates[uniqueId % questionTemplates.length]} (Q${uniqueId})`;
        const questionKey = questionText.trim().toLowerCase();
        const contentKey = `fill_${rule.title.toLowerCase()}_${exampleIndex}_${uniqueId}`;
        
        // Skip if already exists
        if (usedQuestionKeys.has(questionKey) || usedContentKeys.has(contentKey)) {
          continue;
        }
        usedQuestionKeys.add(questionKey);
        usedContentKeys.add(contentKey);
        
        // Generate varied incorrect options
        const options = [
          currentExample,
          otherExamples[0] || `Incorrect option ${uniqueId}`,
          otherExamples[1] || `Incorrect option ${uniqueId + 1}`,
          `Incorrect option ${uniqueId + 2}`,
        ];
        
        // Shuffle options
        for (let j = options.length - 1; j > 0; j--) {
          const k = Math.floor(Math.random() * (j + 1));
          [options[j], options[k]] = [options[k], options[j]];
        }
        
        questions.push({
          question: questionText,
          correctAnswer: currentExample,
          options: options,
          explanation: rule.description,
          order: baseQuestions + generated + i + 1,
        });
        i++;
      }
    }
    
    // Limit to exactly 100 questions
    return questions.slice(0, targetQuestions);
  }
}

export const dbService = new DatabaseService();

