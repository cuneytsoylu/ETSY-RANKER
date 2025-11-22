// Storage service for saving and retrieving analysis data
export interface SavedAnalysis {
  id: string;
  type: 'keyword' | 'product';
  keyword?: string;
  productType?: string;
  data: any;
  timestamp: number;
  tags?: string[];
  notes?: string;
  favorite?: boolean;
}

const STORAGE_KEYS = {
  KEYWORD_ANALYSES: 'etsy_keyword_analyses',
  PRODUCT_ANALYSES: 'etsy_product_analyses',
  SETTINGS: 'etsy_settings',
  FAVORITES: 'etsy_favorites'
};

export const storageService = {
  // Save keyword analysis
  saveKeywordAnalysis(keyword: string, data: any, tags?: string[], notes?: string): string {
    const id = `kw_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const saved: SavedAnalysis = {
      id,
      type: 'keyword',
      keyword,
      data,
      timestamp: Date.now(),
      tags: tags || [],
      notes: notes || '',
      favorite: false
    };
    
    const existing = this.getKeywordAnalyses();
    existing.unshift(saved);
    // Keep only last 100 analyses
    const limited = existing.slice(0, 100);
    localStorage.setItem(STORAGE_KEYS.KEYWORD_ANALYSES, JSON.stringify(limited));
    return id;
  },

  // Save product analysis
  saveProductAnalysis(productType: string, data: any, tags?: string[], notes?: string): string {
    const id = `prod_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const saved: SavedAnalysis = {
      id,
      type: 'product',
      productType,
      data,
      timestamp: Date.now(),
      tags: tags || [],
      notes: notes || '',
      favorite: false
    };
    
    const existing = this.getProductAnalyses();
    existing.unshift(saved);
    const limited = existing.slice(0, 100);
    localStorage.setItem(STORAGE_KEYS.PRODUCT_ANALYSES, JSON.stringify(limited));
    return id;
  },

  // Get all keyword analyses
  getKeywordAnalyses(): SavedAnalysis[] {
    const stored = localStorage.getItem(STORAGE_KEYS.KEYWORD_ANALYSES);
    return stored ? JSON.parse(stored) : [];
  },

  // Get all product analyses
  getProductAnalyses(): SavedAnalysis[] {
    const stored = localStorage.getItem(STORAGE_KEYS.PRODUCT_ANALYSES);
    return stored ? JSON.parse(stored) : [];
  },

  // Get all analyses
  getAllAnalyses(): SavedAnalysis[] {
    return [...this.getKeywordAnalyses(), ...this.getProductAnalyses()].sort((a, b) => b.timestamp - a.timestamp);
  },

  // Get analysis by ID
  getAnalysisById(id: string): SavedAnalysis | null {
    const all = this.getAllAnalyses();
    return all.find(a => a.id === id) || null;
  },

  // Delete analysis
  deleteAnalysis(id: string): void {
    const keywords = this.getKeywordAnalyses();
    const products = this.getProductAnalyses();
    
    const filteredKeywords = keywords.filter(a => a.id !== id);
    const filteredProducts = products.filter(a => a.id !== id);
    
    localStorage.setItem(STORAGE_KEYS.KEYWORD_ANALYSES, JSON.stringify(filteredKeywords));
    localStorage.setItem(STORAGE_KEYS.PRODUCT_ANALYSES, JSON.stringify(filteredProducts));
  },

  // Update analysis (notes, tags, favorite)
  updateAnalysis(id: string, updates: Partial<SavedAnalysis>): void {
    const keywords = this.getKeywordAnalyses();
    const products = this.getProductAnalyses();
    
    const keywordIndex = keywords.findIndex(a => a.id === id);
    const productIndex = products.findIndex(a => a.id === id);
    
    if (keywordIndex !== -1) {
      keywords[keywordIndex] = { ...keywords[keywordIndex], ...updates };
      localStorage.setItem(STORAGE_KEYS.KEYWORD_ANALYSES, JSON.stringify(keywords));
    }
    
    if (productIndex !== -1) {
      products[productIndex] = { ...products[productIndex], ...updates };
      localStorage.setItem(STORAGE_KEYS.PRODUCT_ANALYSES, JSON.stringify(products));
    }
  },

  // Get favorites
  getFavorites(): SavedAnalysis[] {
    const all = this.getAllAnalyses();
    return all.filter(a => a.favorite).sort((a, b) => b.timestamp - a.timestamp);
  },

  // Toggle favorite
  toggleFavorite(id: string): void {
    const analysis = this.getAnalysisById(id);
    if (analysis) {
      this.updateAnalysis(id, { favorite: !analysis.favorite });
    }
  },

  // Search analyses
  searchAnalyses(query: string): SavedAnalysis[] {
    const all = this.getAllAnalyses();
    const lowerQuery = query.toLowerCase();
    return all.filter(a => 
      (a.keyword?.toLowerCase().includes(lowerQuery)) ||
      (a.productType?.toLowerCase().includes(lowerQuery)) ||
      (a.notes?.toLowerCase().includes(lowerQuery)) ||
      (a.tags?.some(tag => tag.toLowerCase().includes(lowerQuery)))
    );
  },

  // Filter by tags
  filterByTags(tags: string[]): SavedAnalysis[] {
    const all = this.getAllAnalyses();
    return all.filter(a => tags.some(tag => a.tags?.includes(tag)));
  },

  // Clear all data
  clearAll(): void {
    localStorage.removeItem(STORAGE_KEYS.KEYWORD_ANALYSES);
    localStorage.removeItem(STORAGE_KEYS.PRODUCT_ANALYSES);
    localStorage.removeItem(STORAGE_KEYS.FAVORITES);
  }
};

