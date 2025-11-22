import React, { useState, useRef, useEffect } from 'react';
import { 
  Search, 
  TrendingUp, 
  ShoppingBag, 
  Users, 
  Award, 
  ExternalLink, 
  Loader2, 
  AlertCircle,
  BarChart3,
  Tag,
  Copy,
  Image as ImageIcon,
  UploadCloud,
  Check,
  Sparkles,
  Camera,
  List,
  ScanEye,
  Download,
  FileText,
  History,
  Star,
  StarOff,
  X,
  Moon,
  Sun,
  BarChart2,
  GitCompare,
  Save,
  Edit,
  Trash2,
  Plus
} from 'lucide-react';
import { storageService, SavedAnalysis } from './services/storageService';
import { exportService } from './services/exportService';
import { templateService, DescriptionTemplate } from './services/templateService';
import { 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer 
} from 'recharts';

// --- CONSTANTS & CONFIG ---
const API_KEY = import.meta.env.VITE_GOOGLE_GENAI_API_KEY || "";

const ETSY_ORANGE = "text-orange-600";
const ETSY_BG = "bg-orange-600";

// --- AI SERVICE LAYER ---

/**
 * Converts a File object to a Base64 string for Gemini
 */
const fileToGenerativePart = async (file: File) => {
  const base64EncodedDataPromise = new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      resolve(result.split(',')[1]);
    };
    reader.readAsDataURL(file);
  });
  return {
    inlineData: { data: await base64EncodedDataPromise, mimeType: file.type },
  };
};

async function fetchWithRetry(url: string, options: RequestInit, retries = 3, backoff = 1000): Promise<any> {
  try {
    const response = await fetch(url, options);
    if (!response.ok) {
        if ((response.status === 503 || response.status === 429) && retries > 0) {
            await new Promise(r => setTimeout(r, backoff));
            return fetchWithRetry(url, options, retries - 1, backoff * 2);
        }
        throw new Error(`API Error: ${response.status} ${response.statusText}`);
    }
    return response.json();
  } catch (err) {
    if (retries > 0) {
        await new Promise(r => setTimeout(r, backoff));
        return fetchWithRetry(url, options, retries - 1, backoff * 2);
    }
    throw err;
  }
}

/**
 * Analyzes Keyword (Text-based) - UPDATED STRICT LOGIC
 */
async function analyzeKeyword(keyword: string) {
  const prompt = `
    Act as a Senior Etsy SEO Expert. Perform a "Deep Scrape Simulation" for the keyword: "${keyword}".

    CRITICAL INSTRUCTIONS:
    1. Use the Google Search tool to search specifically for: "site:etsy.com ${keyword}".
    2. ANALYZE the search snippets. Look for "2k+ bought in past month", "Bestseller", pricing, and listing density.
    3. DO NOT HALLUCINATE NUMBERS. Derive your estimates from the snippets found.
       - If snippets show high "bought in past month" counts, set volume to "High" or "Very High".
       - If snippets show many ads or big brands, set competition to "High".
    4. GENERATE a JSON response strictly following this schema:
    {
      "score": number (0-100, where 100 is high opportunity/low competition),
      "searchVolumeLabel": string ("Low", "Medium", "High", "Very High"),
      "competitionLabel": string ("Low", "Medium", "High"),
      "summary": "One sentence analysis of why this score was given based on evidence.",
      "trendData": [
         {"month": "Jan", "value": number}, ... (simulate a 12 month seasonality curve based on the niche)
      ],
      "relatedKeywords": [
         {"keyword": string, "estimatedSearches": string, "ctr": string, "competition": "Low"|"Med"|"High"}
      ],
      "marketLeaders": [
         {"title": string, "price": string, "shop": string (infer from title if possible, else 'Unknown')}
      ],
      "generatedTitles": [
         "SEO optimized title 1 (max 140 chars)",
         "SEO optimized title 2"
      ],
      "priceAnalysis": {
         "minPrice": number,
         "maxPrice": number,
         "avgPrice": number,
         "medianPrice": number,
         "priceRange": string (e.g., "$15-$45"),
         "recommendedPrice": string (competitive pricing suggestion)
      }
    }
    Return ONLY raw JSON. No markdown formatting.
  `;

  const payload = {
    contents: [{ parts: [{ text: prompt }] }],
    tools: [{ google_search: {} }]
  };

  const data = await fetchWithRetry(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }
  );

  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
  const groundingChunks = data.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  
  // Filter sources to ONLY show Etsy links (Validation Step)
  const validSources: Array<{ title: string; uri: string }> = [];
  if (groundingChunks) {
      groundingChunks.forEach((chunk: any) => {
          if (chunk.web && chunk.web.uri && chunk.web.uri.includes('etsy.com')) {
              validSources.push({ title: chunk.web.title || 'Etsy Listing', uri: chunk.web.uri });
          }
      });
  }

  let cleanedJson = rawText.replace(/```json/g, '').replace(/```/g, '').trim();
  return { analysis: JSON.parse(cleanedJson), sources: validSources };
}

/**
 * Analyzes Image (Multimodal) - WITH REAL ETSY DATA
 * First extracts product type from image, then searches Etsy for real data
 */
async function analyzeImageForSEO(imageFile: File) {
  const imagePart = await fileToGenerativePart(imageFile);
  
  // STEP 1: Extract product type and key info from image
  const extractionPrompt = `
    Analyze this product image and identify:
    1. What type of product is this? (e.g., "rug", "poster", "t-shirt", "mug", "art print", "decor")
    2. What are the main keywords to describe this product? (3-5 key terms that buyers would search for)
    3. What style or theme? (e.g., "Kaws style", "cyberpunk", "boho", "minimalist", "vintage")
    
    Return ONLY a JSON object (no markdown, no code blocks):
    {
      "productType": "rug",
      "mainKeywords": ["kaws rug", "robot rug", "gamer rug"],
      "style": "kaws style cyberpunk"
    }
  `;

  const extractionPayload = {
    contents: [{
      role: "user",
      parts: [
        { text: extractionPrompt },
        imagePart
      ]
    }]
  };

  const extractionData = await fetchWithRetry(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(extractionPayload)
    }
  );

  const extractionText = extractionData.candidates?.[0]?.content?.parts?.[0]?.text;
  let cleanedExtraction = extractionText.replace(/```json/g, '').replace(/```/g, '').trim();
  const productInfo = JSON.parse(cleanedExtraction);
  
  // STEP 2: Search Etsy for real data using the extracted keywords
  const searchKeywords = productInfo.mainKeywords.join(' OR ');
  const searchQuery = `site:etsy.com ${searchKeywords}`;
  
  const analysisPrompt = `
    You are an expert Etsy SEO Copywriter. The user has uploaded an image of a ${productInfo.productType} with ${productInfo.style} style.

    CRITICAL INSTRUCTIONS:
    1. Use the Google Search tool to search for: "${searchQuery}"
    2. ANALYZE real Etsy listings from the search results:
       - Extract actual tags used by successful sellers (look for tags in listings)
       - Analyze real title patterns and structures from top listings
       - Study actual description formats and styles from successful sellers
       - Note common keywords and phrases that appear frequently
       - Identify what makes top listings successful
    3. Based on the REAL Etsy data you find, generate recommendations following this EXACT format:

    1. "popularTags": Generate EXACTLY 13 tags based on REAL tags you found in Etsy listings.
       - CRITICAL: Each tag must be MAX 20 characters (including spaces)
       - Use actual tags from successful Etsy listings, prioritize the most common ones
       - Mix broad and specific tags based on what you see in real listings
       - These should be the BEST 13 tags - most relevant and searchable based on real data

    2. "titleOptions": Generate 5 different title variations (aim for 130-140 characters).
       - Base these on REAL title patterns you see in successful Etsy listings
       - Format: "Main Product Name – Style/Design | Key Features | Target Audience/Use Case"
       - Use em dashes (–) and pipes (|) for separation
       - Include keywords that appear frequently in successful listings
       - Each variation should target different keyword combinations found in real listings

    3. "descriptionOptions": Generate 3 different description variations.
       Each description MUST follow this EXACT structure (use emojis strategically):
       
       - "intro": Start with an emoji and catchy hook (🧠, 🎨, etc.), then 1-2 engaging paragraphs
         * Base the style on successful Etsy listings you found
         * Use emotional appeal and connect to trends
         * Mention key design elements from the image
         * Use emojis naturally (🧩🔧, 🚀, etc.)
       
       - "whyLoveIt": Array of 6-10 bullet points, each starting with an emoji (🎨, 🤖, 🎮, etc.)
         * Focus on benefits that appear in successful listings
         * Be specific and detailed
         * Example: "🎨 Iconic Street Style Collab Look – Inspired by collectible vinyl toys..."
       
       - "productFeatures": Array of feature sections with emojis (🧵, 🪡, 🎨, etc.)
         * Based on common features in similar Etsy listings
         * Material options, sizes, care instructions
         * Technical details, customization options
       
       - "careInstructions": Array of care/maintenance bullet points
         * Based on standard care info in similar listings
         * Machine washable, temperature limits, cleaning methods
       
       - "perfectFor": Array of use case/target audience bullet points
         * Based on target audiences you see in successful listings
         * Who would buy this, where it's used
       
       - "shippingInfo": Brief shipping and delivery information with emojis (📦, 🚛, etc.)
         * Standard shipping info format from Etsy listings
         * Production time, shipping time, packaging details
       
       - "keywordBlock": VERY LONG paragraph (200-300 words) stuffed with:
         * Keywords you found in successful listings
         * Long-tail keywords from real Etsy descriptions
         * Related product names and variations
         * Style descriptors from actual listings
         * Use cases mentioned in real listings
         * Comma-separated, natural flow
         * This should be dense with SEO keywords while still being readable
       
       - "policyNote": Optional brief note about custom orders, returns, etc. if relevant

    4. "presentationIdeas": Generate 5-7 creative presentation ideas.
       - Based on how similar products are presented in successful Etsy listings
       - Be specific: "Lifestyle shot in a gamer room with RGB lighting and sneaker collection visible"
       - Include: photo angles, styling props, lighting suggestions, video concepts
       - Each idea should be actionable and detailed

    5. "category": Suggest category based on where similar products are listed on Etsy (e.g., "Home & Living > Rugs > Area Rugs")
    6. "attributes": List 5-7 key attributes detected from the image (style, colors, materials, cultural references, etc.)
    7. "productType": "${productInfo.productType}"
    8. "targetAudience": Based on who buys similar products on Etsy (be specific: "hypebeasts, gamers, sneakerheads, collectors")

    CRITICAL: 
    - ALL recommendations must be based on REAL Etsy data you find, not generic knowledge
    - Use the exact format specified above
    - Tags, titles, and keywords should come from actual successful listings
    - Make it feel authentic like real Etsy sellers write
    - Use emojis naturally throughout descriptions (not excessive, but strategic)
    - The keywordBlock should include keywords from real listings

    Return ONLY JSON (no markdown, no code blocks):
    {
      "productType": "...",
      "targetAudience": "...",
      "popularTags": ["tag1", "tag2", ...],
      "titleOptions": ["title 1", "title 2", ...],
      "descriptionOptions": [
        {
          "intro": "...",
          "whyLoveIt": ["...", "..."],
          "productFeatures": ["...", "..."],
          "careInstructions": ["...", "..."],
          "perfectFor": ["...", "..."],
          "shippingInfo": "...",
          "keywordBlock": "...",
          "policyNote": "..." (optional)
        },
        ...
      ],
      "presentationIdeas": ["idea 1", "idea 2", ...],
      "category": "...",
      "attributes": ["...", "..."]
    }
  `;

  const analysisPayload = {
    contents: [{ parts: [{ text: analysisPrompt }] }],
    tools: [{ google_search: {} }]
  };

  const analysisData = await fetchWithRetry(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(analysisPayload)
    }
  );

  const rawText = analysisData.candidates?.[0]?.content?.parts?.[0]?.text;
  let cleanedJson = rawText.replace(/```json/g, '').replace(/```/g, '').trim();
  return JSON.parse(cleanedJson);
}

// --- SUB-COMPONENTS ---

const MetricCard = ({ title, value, subtext, icon: Icon, colorClass = "text-slate-900", darkMode = false }: {
  title: string;
  value: string | number;
  subtext?: string;
  icon: React.ComponentType<any>;
  colorClass?: string;
  darkMode?: boolean;
}) => (
  <div className={`p-6 rounded-xl shadow-sm border hover:shadow-md transition-shadow ${
    darkMode ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-100'
  }`}>
    <div className="flex justify-between items-start mb-4">
      <div>
        <h3 className={`text-sm font-medium uppercase tracking-wide ${
          darkMode ? 'text-slate-400' : 'text-slate-500'
        }`}>{title}</h3>
        <p className={`text-3xl font-bold mt-1 ${colorClass}`}>{value}</p>
      </div>
      <div className={`p-3 rounded-lg ${darkMode ? 'bg-slate-700' : 'bg-slate-50'} ${colorClass}`}>
        <Icon size={24} />
      </div>
    </div>
    {subtext && <p className={`text-xs font-medium ${darkMode ? 'text-slate-400' : 'text-slate-400'}`}>{subtext}</p>}
  </div>
);

const KeywordTable = ({ keywords, darkMode = false }: { keywords: Array<{ keyword: string; estimatedSearches: string; ctr: string; competition: string }>; darkMode?: boolean }) => (
  <div className={`overflow-hidden rounded-xl border shadow-sm ${
    darkMode ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'
  }`}>
    <div className={`px-6 py-4 border-b flex justify-between items-center ${
      darkMode ? 'bg-slate-700 border-slate-600' : 'bg-slate-50 border-slate-200'
    }`}>
      <h3 className={`font-semibold flex items-center gap-2 ${
        darkMode ? 'text-slate-100' : 'text-slate-800'
      }`}>
        <Tag size={18} className={ETSY_ORANGE} />
        Long-Tail Opportunities
      </h3>
      <span className={`text-xs font-medium px-2 py-1 rounded-full ${
        darkMode ? 'bg-blue-900 text-blue-300' : 'bg-blue-100 text-blue-700'
      }`}>
        {keywords.length} Found
      </span>
    </div>
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className={`border-b ${
            darkMode 
              ? 'text-slate-300 border-slate-600 bg-slate-700/50' 
              : 'text-slate-500 border-slate-100 bg-slate-50/50'
          }`}>
            <th className="px-6 py-3 font-medium">Keyword</th>
            <th className="px-6 py-3 font-medium">Est. Vol</th>
            <th className="px-6 py-3 font-medium">CTR Potential</th>
            <th className="px-6 py-3 font-medium">Difficulty</th>
          </tr>
        </thead>
        <tbody className={`divide-y ${darkMode ? 'divide-slate-700' : 'divide-slate-100'}`}>
          {keywords.map((k, i) => (
            <tr key={i} className={`transition-colors group ${
              darkMode ? 'hover:bg-slate-700' : 'hover:bg-orange-50/30'
            }`}>
              <td className={`px-6 py-3 font-medium group-hover:text-orange-700 ${
                darkMode ? 'text-slate-200' : 'text-slate-700'
              }`}>
                {k.keyword}
              </td>
              <td className={`px-6 py-3 ${darkMode ? 'text-slate-300' : 'text-slate-600'}`}>{k.estimatedSearches}</td>
              <td className={`px-6 py-3 ${darkMode ? 'text-slate-300' : 'text-slate-600'}`}>{k.ctr}</td>
              <td className="px-6 py-3">
                <span className={`px-2 py-1 rounded-md text-xs font-bold ${
                  k.competition === 'High' 
                    ? darkMode ? 'bg-red-900/50 text-red-300' : 'bg-red-100 text-red-700' :
                  k.competition === 'Med' 
                    ? darkMode ? 'bg-yellow-900/50 text-yellow-300' : 'bg-yellow-100 text-yellow-700' :
                  darkMode ? 'bg-green-900/50 text-green-300' : 'bg-green-100 text-green-700'
                }`}>
                  {k.competition}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
);

const TitlesList = ({ titles, type, darkMode = false }: { titles: Array<string | { title: string; price: string; shop?: string }>; type: 'competitor' | 'ai'; darkMode?: boolean }) => (
  <div className={`rounded-xl border shadow-sm h-full flex flex-col ${
    darkMode ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'
  }`}>
    <div className={`px-5 py-3 border-b ${
      darkMode ? 'bg-slate-700 border-slate-600' : 'bg-slate-50 border-slate-200'
    }`}>
      <h3 className={`font-semibold text-sm uppercase tracking-wide ${
        darkMode ? 'text-slate-100' : 'text-slate-800'
      }`}>
        {type === 'competitor' ? 'Top Ranking Listings (Scraped)' : 'AI Optimized Recommendations'}
      </h3>
    </div>
    <div className="p-4 space-y-3 flex-1 overflow-y-auto max-h-[300px] custom-scrollbar">
      {titles.map((item, idx) => (
        <div key={idx} className={`group relative p-3 rounded-lg border transition-all ${
          darkMode
            ? 'border-slate-700 hover:border-orange-600 hover:bg-slate-700'
            : 'border-slate-100 hover:border-orange-200 hover:bg-orange-50'
        }`}>
          {type === 'competitor' && typeof item !== 'string' ? (
            <>
               <p className={`text-sm font-medium line-clamp-2 ${
                 darkMode ? 'text-slate-200' : 'text-slate-700'
               }`}>{item.title}</p>
               <div className={`flex justify-between mt-2 text-xs ${
                 darkMode ? 'text-slate-400' : 'text-slate-500'
               }`}>
                 <span className="flex items-center gap-1"><ShoppingBag size={10}/> {item.shop || 'Etsy Shop'}</span>
                 <span className="font-bold text-green-600">{item.price}</span>
               </div>
            </>
          ) : (
            <>
              <p className="text-sm text-slate-700 pr-6 leading-relaxed">{typeof item === 'string' ? item : item.title}</p>
              <button 
                onClick={() => navigator.clipboard.writeText(typeof item === 'string' ? item : item.title)}
                className="absolute top-3 right-3 text-slate-400 hover:text-orange-600 opacity-0 group-hover:opacity-100 transition-opacity"
                title="Copy"
              >
                <Copy size={14} />
              </button>
            </>
          )}
        </div>
      ))}
    </div>
  </div>
);

const CopyButton = ({ text, label }: { text: string; label?: string }) => {
  const [copied, setCopied] = useState(false);
  const handleCopy = () => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <button 
      onClick={handleCopy}
      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-500 hover:text-orange-600 hover:bg-orange-50 rounded-md transition-colors"
      title="Copy to clipboard"
    >
      {copied ? <Check size={14} className="text-green-600" /> : <Copy size={14} />}
      {label && <span>{copied ? 'Copied!' : label}</span>}
    </button>
  );
};

// --- MAIN APPLICATION ---

export default function App() {
  const [activeTab, setActiveTab] = useState<'research' | 'image' | 'history' | 'compare' | 'dashboard'>('research');
  const [darkMode, setDarkMode] = useState(() => {
    const saved = localStorage.getItem('etsy_dark_mode');
    return saved ? JSON.parse(saved) : false;
  });
  
  // Research State
  const [keyword, setKeyword] = useState("");
  const [resLoading, setResLoading] = useState(false);
  const [resError, setResError] = useState<string | null>(null);
  const [resData, setResData] = useState<any>(null);
  const [resSources, setResSources] = useState<Array<{ title: string; uri: string }>>([]);

  // Image State
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imgLoading, setImgLoading] = useState(false);
  const [imgError, setImgError] = useState<string | null>(null);
  const [imgData, setImgData] = useState<any>(null);
  const [selectedTitleIndex, setSelectedTitleIndex] = useState(0);
  const [selectedDescIndex, setSelectedDescIndex] = useState(0);
  
  // History & Storage State
  const [savedAnalyses, setSavedAnalyses] = useState<SavedAnalysis[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  
  // Comparison State
  const [comparisonItems, setComparisonItems] = useState<SavedAnalysis[]>([]);
  
  // Notes & Tags State
  const [editingNotes, setEditingNotes] = useState<string>("");
  const [editingTags, setEditingTags] = useState<string[]>([]);
  const [editingAnalysisId, setEditingAnalysisId] = useState<string | null>(null);
  
  // Toast/Notification State
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastType, setToastType] = useState<'success' | 'error' | 'info'>('success');
  
  // Delete Confirmation Modal State
  const [deleteConfirm, setDeleteConfirm] = useState<{ id: string; name: string } | null>(null);
  
  // Filter State
  const [filterScoreMin, setFilterScoreMin] = useState<number>(0);
  const [filterScoreMax, setFilterScoreMax] = useState<number>(100);
  const [filterType, setFilterType] = useState<'all' | 'keyword' | 'product'>('all');
  
  // Template State
  const [selectedTemplate, setSelectedTemplate] = useState<DescriptionTemplate | null>(null);
  const [availableTemplates, setAvailableTemplates] = useState<DescriptionTemplate[]>([]);
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Load templates
  useEffect(() => {
    setAvailableTemplates(templateService.getTemplates());
  }, []);
  
  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyPress = (e: KeyboardEvent) => {
      // Ctrl/Cmd + K: Focus search
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        if (activeTab === 'research') {
          const input = document.querySelector('input[type="text"]') as HTMLInputElement;
          input?.focus();
        }
      }
      // Ctrl/Cmd + S: Save current analysis
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        if (activeTab === 'research' && resData) {
          handleSaveAnalysis('keyword', resData);
        } else if (activeTab === 'image' && imgData) {
          handleSaveAnalysis('product', imgData);
        }
      }
      // Ctrl/Cmd + D: Toggle dark mode
      if ((e.ctrlKey || e.metaKey) && e.key === 'd') {
        e.preventDefault();
        toggleDarkMode();
      }
    };
    
    window.addEventListener('keydown', handleKeyPress);
    return () => window.removeEventListener('keydown', handleKeyPress);
  }, [activeTab, resData, imgData]);
  
  // Load saved analyses on mount
  useEffect(() => {
    loadSavedAnalyses();
  }, []);
  
  // Apply dark mode
  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    localStorage.setItem('etsy_dark_mode', JSON.stringify(darkMode));
  }, [darkMode]);
  
  const loadSavedAnalyses = () => {
    const all = storageService.getAllAnalyses();
    setSavedAnalyses(all);
  };
  
  const toggleDarkMode = () => {
    setDarkMode(!darkMode);
  };

  // HANDLERS - RESEARCH
  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyword.trim() || !API_KEY) {
      setResError("API key is required. Please set VITE_GOOGLE_GENAI_API_KEY in your .env file.");
      return;
    }
    setResLoading(true);
    setResError(null);
    setResData(null);
    setResSources([]);
    try {
      const { analysis, sources } = await analyzeKeyword(keyword);
      setResData(analysis);
      setResSources(sources);
      // Auto-save analysis
      storageService.saveKeywordAnalysis(keyword, analysis);
      loadSavedAnalyses();
    } catch (err) {
      setResError("Failed to analyze keyword. Please try again.");
      console.error(err);
    } finally {
      setResLoading(false);
    }
  };
  
  // HANDLERS - SAVE & EXPORT
  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToastMessage(message);
    setToastType(type);
    // Modal'lar manuel kapatılacak, otomatik kapanma yok
  };
  
  const handleSaveAnalysis = (type: 'keyword' | 'product', data: any, tags?: string[], notes?: string) => {
    try {
      if (type === 'keyword' && keyword) {
        storageService.saveKeywordAnalysis(keyword, data, tags, notes);
        showToast(`Analysis saved: "${keyword}"`, 'success');
      } else if (type === 'product' && imgData?.productType) {
        storageService.saveProductAnalysis(imgData.productType, data, tags, notes);
        showToast(`Analysis saved: "${imgData.productType}"`, 'success');
      } else {
        showToast('Nothing to save', 'error');
        return;
      }
      loadSavedAnalyses();
    } catch (error) {
      showToast('Failed to save analysis', 'error');
      console.error(error);
    }
  };
  
  const handleSaveWithNotes = (type: 'keyword' | 'product', data: any) => {
    // Open modal to add notes and tags
    const analysisId = type === 'keyword' 
      ? storageService.saveKeywordAnalysis(keyword || '', data)
      : storageService.saveProductAnalysis(imgData?.productType || '', data);
    
    setEditingAnalysisId(analysisId);
    setEditingNotes('');
    setEditingTags([]);
    showToast('Add notes and tags to your analysis', 'info');
  };
  
  const handleExportCSV = (type: 'keyword' | 'product') => {
    if (type === 'keyword' && resData && keyword) {
      exportService.exportKeywordToCSV(keyword, resData);
    } else if (type === 'product' && imgData) {
      exportService.exportProductToCSV(imgData.productType || 'product', imgData);
    }
  };
  
  const handleExportPDF = (type: 'keyword' | 'product') => {
    // Create a temporary div with content
    const contentDiv = document.createElement('div');
    contentDiv.innerHTML = type === 'keyword' 
      ? generateKeywordPDFContent(keyword, resData)
      : generateProductPDFContent(imgData);
    exportService.exportToPDF(
      type === 'keyword' ? `Keyword Analysis: ${keyword}` : `Product Analysis: ${imgData?.productType}`,
      contentDiv
    );
  };
  
  const generateKeywordPDFContent = (kw: string, data: any): string => {
    return `
      <h1>Keyword Analysis: ${kw}</h1>
      <p><strong>Score:</strong> ${data.score}/100</p>
      <p><strong>Search Volume:</strong> ${data.searchVolumeLabel}</p>
      <p><strong>Competition:</strong> ${data.competitionLabel}</p>
      <p><strong>Summary:</strong> ${data.summary}</p>
      <h2>Related Keywords</h2>
      <table>
        <tr><th>Keyword</th><th>Volume</th><th>CTR</th><th>Competition</th></tr>
        ${data.relatedKeywords?.map((k: any) => 
          `<tr><td>${k.keyword}</td><td>${k.estimatedSearches}</td><td>${k.ctr}</td><td>${k.competition}</td></tr>`
        ).join('')}
      </table>
    `;
  };
  
  const generateProductPDFContent = (data: any): string => {
    return `
      <h1>Product Analysis: ${data.productType}</h1>
      <p><strong>Target Audience:</strong> ${data.targetAudience}</p>
      <p><strong>Category:</strong> ${data.category}</p>
      <h2>Tags</h2>
      <p>${data.popularTags?.join(', ')}</p>
      <h2>Title Options</h2>
      <ul>${data.titleOptions?.map((t: string) => `<li>${t}</li>`).join('')}</ul>
    `;
  };
  
  // HANDLERS - COMPARISON
  const handleAddToComparison = (analysis: SavedAnalysis) => {
    if (comparisonItems.length >= 5) {
      showToast('Maximum 5 items can be compared', 'error');
      return;
    }
    if (comparisonItems.find(a => a.id === analysis.id)) {
      showToast('This item is already in comparison', 'info');
      return;
    }
    setComparisonItems([...comparisonItems, analysis]);
    showToast(`Added "${analysis.keyword || analysis.productType}" to comparison`, 'success');
  };
  
  const handleRemoveFromComparison = (id: string) => {
    setComparisonItems(comparisonItems.filter(a => a.id !== id));
  };
  
  // HANDLERS - NOTES & TAGS
  const handleEditAnalysis = (analysis: SavedAnalysis) => {
    setEditingAnalysisId(analysis.id);
    setEditingNotes(analysis.notes || '');
    setEditingTags(analysis.tags || []);
  };
  
  const handleSaveEdit = () => {
    if (editingAnalysisId) {
      storageService.updateAnalysis(editingAnalysisId, {
        notes: editingNotes,
        tags: editingTags
      });
      setEditingAnalysisId(null);
      setEditingNotes('');
      setEditingTags([]);
      loadSavedAnalyses();
    }
  };
  
  const handleToggleFavorite = (id: string) => {
    storageService.toggleFavorite(id);
    loadSavedAnalyses();
  };
  
  const handleDeleteAnalysis = (id: string) => {
    const analysis = savedAnalyses.find(a => a.id === id);
    if (analysis) {
      setDeleteConfirm({
        id,
        name: analysis.keyword || analysis.productType || 'this analysis'
      });
    }
  };
  
  const confirmDelete = () => {
    if (deleteConfirm) {
      storageService.deleteAnalysis(deleteConfirm.id);
      loadSavedAnalyses();
      setDeleteConfirm(null);
      // Silme işlemi sonrası toast gösterme - kullanıcı istemedi
    }
  };
  
  // Filtered analyses
  const filteredAnalyses = savedAnalyses.filter(a => {
    if (searchQuery && !(
      a.keyword?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.productType?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.notes?.toLowerCase().includes(searchQuery.toLowerCase())
    )) return false;
    
    if (selectedTags.length > 0 && !selectedTags.some(tag => a.tags?.includes(tag))) return false;
    
    if (filterType !== 'all' && a.type !== filterType) return false;
    
    if (a.type === 'keyword' && a.data?.score !== undefined) {
      if (a.data.score < filterScoreMin || a.data.score > filterScoreMax) return false;
    }
    
    return true;
  });
  
  // Get all unique tags
  const allTags = Array.from(new Set(savedAnalyses.flatMap(a => a.tags || [])));
  
  // Dashboard stats
  const dashboardStats = {
    totalAnalyses: savedAnalyses.length,
    keywordAnalyses: savedAnalyses.filter(a => a.type === 'keyword').length,
    productAnalyses: savedAnalyses.filter(a => a.type === 'product').length,
    favorites: savedAnalyses.filter(a => a.favorite).length,
    avgScore: savedAnalyses
      .filter(a => a.type === 'keyword' && a.data?.score)
      .reduce((sum, a) => sum + (a.data.score || 0), 0) / 
      (savedAnalyses.filter(a => a.type === 'keyword' && a.data?.score).length || 1),
    mostAnalyzed: savedAnalyses
      .filter(a => a.type === 'keyword')
      .reduce((acc: any, a) => {
        const kw = a.keyword || '';
        acc[kw] = (acc[kw] || 0) + 1;
        return acc;
      }, {} as Record<string, number>)
  };

  // HANDLERS - IMAGE
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
      setImgData(null);
      setImgError(null);
    }
  };

  const handleImageAnalyze = async () => {
    if (!imageFile || !API_KEY) {
      setImgError("API key is required. Please set VITE_GOOGLE_GENAI_API_KEY in your .env file.");
      return;
    }
    setImgLoading(true);
    setImgError(null);
    setSelectedTitleIndex(0);
    setSelectedDescIndex(0);
    try {
      const data = await analyzeImageForSEO(imageFile);
      setImgData(data);
    } catch (err) {
      console.error(err);
      setImgError("Failed to analyze image. Ensure it is a clear product photo.");
    } finally {
      setImgLoading(false);
    }
  };


  // Helper to construct full description for copy
  const getFullDescription = (descIndex: number = 0) => {
    if (!imgData?.descriptionOptions?.[descIndex]) return "";
    const desc = imgData.descriptionOptions[descIndex];
    let fullDesc = desc.intro || "";
    
    if (desc.whyLoveIt && desc.whyLoveIt.length > 0) {
      fullDesc += `\n\n🚀 Why You'll Love It:\n${desc.whyLoveIt.map((i: string) => `• ${i}`).join('\n')}`;
    }
    
    if (desc.productFeatures && desc.productFeatures.length > 0) {
      fullDesc += `\n\n✨ Product Features:\n${desc.productFeatures.map((f: string) => `• ${f}`).join('\n')}`;
    }
    
    if (desc.careInstructions && desc.careInstructions.length > 0) {
      fullDesc += `\n\n🧼 Care Instructions:\n${desc.careInstructions.map((c: string) => `• ${c}`).join('\n')}`;
    }
    
    if (desc.perfectFor && desc.perfectFor.length > 0) {
      fullDesc += `\n\n🎁 Perfect For:\n${desc.perfectFor.map((p: string) => `• ${p}`).join('\n')}`;
    }
    
    if (desc.shippingInfo) {
      fullDesc += `\n\n🚚 Shipping & Delivery:\n${desc.shippingInfo}`;
    }
    
    if (desc.keywordBlock) {
      fullDesc += `\n\n${desc.keywordBlock}`;
    }
    
    if (desc.policyNote) {
      fullDesc += `\n\n📌 ${desc.policyNote}`;
    }
    
    return fullDesc;
  };

  return (
    <div className={`min-h-screen font-sans pb-20 transition-colors ${
      darkMode ? 'bg-slate-900 text-slate-100' : 'bg-slate-50 text-slate-900'
    }`}>
      {/* Header */}
      <header className={`border-b sticky top-0 z-20 transition-colors ${
        darkMode ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'
      }`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className={`p-2 rounded-lg ${ETSY_BG}`}>
              <ShoppingBag className="text-white" size={20} />
            </div>
            <span className="text-xl font-bold tracking-tight">Etsy<span className={ETSY_ORANGE}>Ranker</span> AI</span>
          </div>
          
          {/* Tab Navigation */}
          <div className={`flex p-1 rounded-lg gap-1 overflow-x-auto transition-colors ${
            darkMode ? 'bg-slate-700' : 'bg-slate-100'
          }`}>
            <button
              onClick={() => setActiveTab('research')}
              className={`px-3 py-2 rounded-md text-xs font-medium transition-all whitespace-nowrap ${
                activeTab === 'research' 
                  ? darkMode 
                    ? 'bg-slate-600 text-white shadow-sm' 
                    : 'bg-white text-slate-900 shadow-sm'
                  : darkMode
                    ? 'text-slate-300 hover:text-slate-100'
                    : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              Research
            </button>
            <button
              onClick={() => setActiveTab('image')}
              className={`px-3 py-2 rounded-md text-xs font-medium transition-all flex items-center gap-1 whitespace-nowrap ${
                activeTab === 'image' 
                  ? darkMode 
                    ? 'bg-slate-600 text-white shadow-sm' 
                    : 'bg-white text-slate-900 shadow-sm'
                  : darkMode
                    ? 'text-slate-300 hover:text-slate-100'
                    : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              <Camera size={12} />
              Optimizer
            </button>
            <button
              onClick={() => setActiveTab('compare')}
              className={`px-3 py-2 rounded-md text-xs font-medium transition-all flex items-center gap-1 whitespace-nowrap ${
                activeTab === 'compare' 
                  ? darkMode 
                    ? 'bg-slate-600 text-white shadow-sm' 
                    : 'bg-white text-slate-900 shadow-sm'
                  : darkMode
                    ? 'text-slate-300 hover:text-slate-100'
                    : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              <GitCompare size={12} />
              Compare
            </button>
            <button
              onClick={() => setActiveTab('history')}
              className={`px-3 py-2 rounded-md text-xs font-medium transition-all flex items-center gap-1 whitespace-nowrap ${
                activeTab === 'history' 
                  ? darkMode 
                    ? 'bg-slate-600 text-white shadow-sm' 
                    : 'bg-white text-slate-900 shadow-sm'
                  : darkMode
                    ? 'text-slate-300 hover:text-slate-100'
                    : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              <History size={12} />
              History
            </button>
            <button
              onClick={() => setActiveTab('dashboard')}
              className={`px-3 py-2 rounded-md text-xs font-medium transition-all flex items-center gap-1 whitespace-nowrap ${
                activeTab === 'dashboard' 
                  ? darkMode 
                    ? 'bg-slate-600 text-white shadow-sm' 
                    : 'bg-white text-slate-900 shadow-sm'
                  : darkMode
                    ? 'text-slate-300 hover:text-slate-100'
                    : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              <BarChart2 size={12} />
              Dashboard
            </button>
          </div>
          
          {/* Dark Mode Toggle */}
          <button
            onClick={toggleDarkMode}
            className={`p-2 rounded-lg transition-colors ${
              darkMode ? 'hover:bg-slate-700' : 'hover:bg-slate-100'
            }`}
            title="Toggle dark mode"
          >
            {darkMode ? <Sun size={18} className="text-yellow-500" /> : <Moon size={18} className="text-slate-600" />}
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8">
        
        {/* ================== KEYWORD RESEARCH TAB ================== */}
        {activeTab === 'research' && (
          <div className="animate-in fade-in duration-500">
            <div className="max-w-3xl mx-auto text-center mb-12">
              <h1 className="text-3xl md:text-4xl font-extrabold text-slate-900 mb-4">
                Find Your Next <span className={ETSY_ORANGE}>Bestseller</span>
              </h1>
              <p className="text-slate-500 mb-8 text-lg">
                Evidence-based keyword research powered by live market analysis.
              </p>
              
              <form onSubmit={handleSearch} className="relative group">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                  <Search className={darkMode ? "text-slate-400" : "text-slate-400"} size={22} />
                </div>
                <input
                  type="text"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="Enter a product keyword (e.g., 'linen dress', 'custom mug')"
                  className={`w-full pl-12 pr-4 py-4 rounded-full border-2 shadow-sm text-lg focus:outline-none focus:border-orange-500 focus:ring-4 focus:ring-orange-100 transition-all ${
                    darkMode 
                      ? 'bg-slate-800 border-slate-600 text-slate-100 placeholder-slate-400' 
                      : 'bg-white border-slate-200 text-slate-900'
                  }`}
                  disabled={resLoading}
                />
                <button
                  type="submit"
                  disabled={resLoading || !keyword}
                  className={`absolute right-2 top-2 bottom-2 px-6 rounded-full font-semibold text-white shadow-sm transition-all flex items-center gap-2 ${
                    resLoading ? 'bg-slate-300 cursor-not-allowed' : 'bg-orange-600 hover:bg-orange-700 hover:scale-105'
                  }`}
                >
                  {resLoading ? <Loader2 className="animate-spin" size={20} /> : 'Analyze'}
                </button>
              </form>
            </div>

            {resError && (
              <div className={`max-w-2xl mx-auto mb-8 p-4 border rounded-xl flex items-center gap-3 ${
                darkMode 
                  ? 'bg-red-900/30 border-red-700 text-red-300' 
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}>
                <AlertCircle size={20} />
                <p>{resError}</p>
              </div>
            )}

            {resData && !resLoading && (
              <div className="space-y-8 animate-in slide-in-from-bottom-4 duration-700">
                {/* Export & Save Actions */}
                <div className="flex gap-2 justify-end">
                  <button
                    onClick={() => handleSaveWithNotes('keyword', resData)}
                    className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 flex items-center gap-2"
                    title="Save analysis with notes and tags"
                  >
                    <Save size={16} />
                    Save with Notes
                  </button>
                  <button
                    onClick={() => handleExportCSV('keyword')}
                    className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 flex items-center gap-2"
                  >
                    <Download size={16} />
                    Export CSV
                  </button>
                  <button
                    onClick={() => handleExportPDF('keyword')}
                    className="px-4 py-2 bg-purple-600 text-white rounded-lg text-sm font-medium hover:bg-purple-700 flex items-center gap-2"
                  >
                    <FileText size={16} />
                    Export PDF
                  </button>
                </div>
                
                 {/* Summary Badge */}
                <div className={`p-4 rounded-xl shadow-lg flex items-start sm:items-center gap-4 ${
                  darkMode ? 'bg-indigo-800 text-indigo-100' : 'bg-indigo-900 text-white'
                }`}>
                  <div className="p-2 bg-indigo-800 rounded-lg">
                    <Award className="text-yellow-400" size={24} />
                  </div>
                  <div>
                    <h4 className="font-bold text-indigo-100 text-xs uppercase tracking-wider mb-1">AI Verdict</h4>
                    <p className="text-lg font-medium leading-snug">"{resData.summary}"</p>
                  </div>
                </div>

                {/* Metrics */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <MetricCard 
                    title="Opportunity Score" 
                    value={resData.score} 
                    subtext="/ 100 Points" 
                    icon={Award} 
                    colorClass={resData.score > 70 ? "text-green-600" : resData.score > 40 ? "text-yellow-600" : "text-red-600"}
                    darkMode={darkMode}
                  />
                  <MetricCard 
                    title="Search Volume" 
                    value={resData.searchVolumeLabel} 
                    subtext="Buying Intent"
                    icon={Users} 
                    colorClass="text-blue-600"
                    darkMode={darkMode}
                  />
                  <MetricCard 
                    title="Competition" 
                    value={resData.competitionLabel} 
                    subtext="Listing Density"
                    icon={BarChart3} 
                    colorClass="text-purple-600"
                    darkMode={darkMode}
                  />
                  <MetricCard 
                    title="Trend Forecast" 
                    value={resData.trendData?.[resData.trendData.length - 1]?.value > resData.trendData?.[0]?.value ? "Rising" : "Stable"} 
                    subtext="Next 30 Days"
                    icon={TrendingUp} 
                    colorClass="text-orange-600"
                    darkMode={darkMode}
                  />
                </div>

                {/* Main Content Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                  
                  {/* Left: Chart & Titles */}
                  <div className="lg:col-span-2 space-y-8">
                    {/* Chart */}
                    <div className={`p-6 rounded-xl border shadow-sm ${
                      darkMode ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'
                    }`}>
                      <div className="flex justify-between items-center mb-6">
                        <h3 className="font-bold text-slate-800 flex items-center gap-2">
                          <TrendingUp size={20} className="text-slate-400" />
                          Seasonality & Interest
                        </h3>
                      </div>
                      <ResponsiveContainer width="100%" height={300}>
                        <AreaChart data={resData.trendData} margin={{ top: 10, right: 0, left: -20, bottom: 0 }}>
                          <defs>
                            <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#ea580c" stopOpacity={0.2}/>
                              <stop offset="95%" stopColor="#ea580c" stopOpacity={0}/>
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                          <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{fontSize: 12, fill: '#94a3b8'}} />
                          <YAxis axisLine={false} tickLine={false} tick={{fontSize: 12, fill: '#94a3b8'}} />
                          <Tooltip contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}/>
                          <Area type="monotone" dataKey="value" stroke="#ea580c" strokeWidth={3} fillOpacity={1} fill="url(#colorValue)" />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>

                    {/* Title Analysis Section (Split View) */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 h-[400px]">
                      <TitlesList titles={resData.marketLeaders || []} type="competitor" darkMode={darkMode} />
                      <TitlesList titles={resData.generatedTitles || []} type="ai" darkMode={darkMode} />
                    </div>

                    {/* Price Analysis Section */}
                    {resData.priceAnalysis && (
                      <div className={`p-6 rounded-xl border shadow-sm ${
                        darkMode ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'
                      }`}>
                        <h3 className={`font-bold mb-4 flex items-center gap-2 ${
                          darkMode ? 'text-slate-100' : 'text-slate-800'
                        }`}>
                          <ShoppingBag size={20} className={ETSY_ORANGE} />
                          Price Analysis
                        </h3>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                          <div className={`text-center p-4 rounded-lg ${
                            darkMode ? 'bg-slate-700' : 'bg-slate-50'
                          }`}>
                            <p className={`text-xs mb-1 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>Min Price</p>
                            <p className="text-2xl font-bold text-green-600">${resData.priceAnalysis.minPrice || 'N/A'}</p>
                          </div>
                          <div className={`text-center p-4 rounded-lg ${
                            darkMode ? 'bg-slate-700' : 'bg-slate-50'
                          }`}>
                            <p className={`text-xs mb-1 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>Max Price</p>
                            <p className="text-2xl font-bold text-red-600">${resData.priceAnalysis.maxPrice || 'N/A'}</p>
                          </div>
                          <div className={`text-center p-4 rounded-lg ${
                            darkMode ? 'bg-slate-700' : 'bg-slate-50'
                          }`}>
                            <p className={`text-xs mb-1 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>Average</p>
                            <p className="text-2xl font-bold text-blue-600">${resData.priceAnalysis.avgPrice || 'N/A'}</p>
                          </div>
                          <div className={`text-center p-4 rounded-lg ${
                            darkMode ? 'bg-slate-700' : 'bg-slate-50'
                          }`}>
                            <p className={`text-xs mb-1 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>Median</p>
                            <p className="text-2xl font-bold text-purple-600">${resData.priceAnalysis.medianPrice || 'N/A'}</p>
                          </div>
                        </div>
                        <div className={`mt-4 p-4 border rounded-lg ${
                          darkMode 
                            ? 'bg-orange-900/30 border-orange-700' 
                            : 'bg-orange-50 border-orange-200'
                        }`}>
                          <p className={`text-sm font-medium mb-1 ${
                            darkMode ? 'text-orange-200' : 'text-orange-900'
                          }`}>Price Range</p>
                          <p className={`text-lg font-bold ${
                            darkMode ? 'text-orange-300' : 'text-orange-700'
                          }`}>{resData.priceAnalysis.priceRange || 'N/A'}</p>
                          {resData.priceAnalysis.recommendedPrice && (
                            <p className={`text-sm mt-2 ${
                              darkMode ? 'text-orange-300' : 'text-orange-600'
                            }`}>
                              💡 Recommended: <strong>{resData.priceAnalysis.recommendedPrice}</strong>
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Right: Keywords & Sources */}
                  <div className="space-y-8">
                    <KeywordTable keywords={resData.relatedKeywords || []} darkMode={darkMode} />
                    
                    {/* Evidence */}
                    {resSources.length > 0 && (
                      <div className="bg-slate-900 rounded-xl p-6 text-slate-300 shadow-lg">
                        <h3 className="text-white font-bold mb-4 flex items-center gap-2">
                          <ExternalLink size={16} />
                          Evidence Sources
                        </h3>
                         <p className="text-xs text-slate-400 mb-4">
                          These metrics are derived from real Etsy search results found by Google Gemini.
                        </p>
                        <div className="flex flex-col gap-2 max-h-60 overflow-y-auto custom-scrollbar pr-2">
                          {resSources.map((s, i) => (
                            <a key={i} href={s.uri} target="_blank" rel="noopener noreferrer" className="block p-3 rounded bg-slate-800/50 hover:bg-slate-800 border border-slate-700 transition-colors text-xs truncate">
                               <div className="font-medium text-orange-400 mb-1 truncate">{s.title}</div>
                               <div className="text-slate-500 truncate">{s.uri}</div>
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                </div>
              </div>
            )}
          </div>
        )}

        {/* ================== IMAGE SEO TAB ================== */}
        {activeTab === 'image' && (
          <div className="animate-in fade-in duration-500">
             <div className="max-w-3xl mx-auto text-center mb-8">
              <h1 className="text-3xl font-extrabold text-slate-900 mb-2">
                Etsy Product <span className={ETSY_ORANGE}>Optimizer</span>
              </h1>
              <p className="text-slate-500">
                Upload your product photo. AI will analyze it and generate popular tags, multiple title options, descriptions, and presentation ideas based on Etsy's best practices.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              {/* Left: Upload Area */}
              <div className="lg:col-span-1 space-y-6">
                <div 
                  onClick={() => fileInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-all h-80 flex flex-col items-center justify-center ${
                    imagePreview ? 'border-orange-300 bg-orange-50/30' : 'border-slate-300 hover:border-orange-400 hover:bg-slate-50'
                  }`}
                >
                  <input 
                    type="file" 
                    ref={fileInputRef} 
                    onChange={handleFileSelect} 
                    accept="image/*" 
                    className="hidden" 
                  />
                  
                  {imagePreview ? (
                    <div className="relative w-full h-full">
                      <img src={imagePreview} alt="Preview" className="w-full h-full object-contain rounded-lg" />
                      <div className="absolute inset-0 bg-black/0 hover:bg-black/10 transition-colors flex items-center justify-center">
                        <span className="bg-white/90 text-slate-700 px-3 py-1 rounded-full text-xs font-medium shadow-sm opacity-0 hover:opacity-100">Change Image</span>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mb-4">
                        <UploadCloud className="text-slate-400" size={32} />
                      </div>
                      <p className="font-medium text-slate-700">Click to upload product photo</p>
                      <p className="text-sm text-slate-400 mt-2">JPG, PNG (Max 5MB)</p>
                    </>
                  )}
                </div>

                {/* Template Selection */}
                {availableTemplates.length > 0 && (
                  <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                    <label className="block text-sm font-medium text-slate-700 mb-2">
                      Use Template (Optional)
                    </label>
                    <select
                      value={selectedTemplate?.id || ''}
                      onChange={(e) => {
                        const template = availableTemplates.find(t => t.id === e.target.value);
                        setSelectedTemplate(template || null);
                      }}
                      className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-orange-500"
                    >
                      <option value="">No template</option>
                      {availableTemplates.map(template => (
                        <option key={template.id} value={template.id}>
                          {template.name} - {template.category}
                        </option>
                      ))}
                    </select>
                    {selectedTemplate && (
                      <p className="text-xs text-slate-500 mt-2">
                        {selectedTemplate.description}
                      </p>
                    )}
                  </div>
                )}

                <button
                  onClick={handleImageAnalyze}
                  disabled={!imageFile || imgLoading}
                  className={`w-full py-4 rounded-xl font-bold text-white shadow-md transition-all flex items-center justify-center gap-2 ${
                    !imageFile || imgLoading ? 'bg-slate-300 cursor-not-allowed' : 'bg-orange-600 hover:bg-orange-700 hover:scale-[1.02]'
                  }`}
                >
                  {imgLoading ? (
                    <>
                      <Loader2 className="animate-spin" size={20} />
                      Analyzing Product...
                    </>
                  ) : (
                    <>
                      <ScanEye size={20} />
                      Analyze Product
                    </>
                  )}
                </button>
                
                {imgError && (
                   <div className="p-3 bg-red-50 text-red-700 text-sm rounded-lg border border-red-100 flex items-center gap-2">
                     <AlertCircle size={16} /> {imgError}
                   </div>
                )}
              </div>

              {/* Right: Results */}
              <div className="lg:col-span-2 space-y-6">
                {!imgData && !imgLoading && (
                   <div className="h-full flex flex-col items-center justify-center text-slate-400 border-2 border-dashed border-slate-200 rounded-2xl min-h-[300px]">
                     <ImageIcon size={48} className="mb-4 opacity-20" />
                     <p>Upload a product image to see optimized details.</p>
                   </div>
                )}

                {imgLoading && (
                  <div className="h-full flex flex-col items-center justify-center min-h-[300px] space-y-4">
                    <div className="w-12 h-12 border-4 border-orange-200 border-t-orange-600 rounded-full animate-spin"></div>
                    <p className="text-slate-500 animate-pulse">Analyzing product features, style, and market opportunities...</p>
                  </div>
                )}

                {imgData && (
                  <div className="animate-in slide-in-from-right-4 duration-500 space-y-6">
                    {/* Export & Save Actions */}
                    <div className="flex gap-2 justify-end">
                      <button
                        onClick={() => handleSaveWithNotes('product', imgData)}
                        className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 flex items-center gap-2"
                        title="Save analysis with notes and tags"
                      >
                        <Save size={16} />
                        Save with Notes
                      </button>
                      <button
                        onClick={() => handleExportCSV('product')}
                        className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 flex items-center gap-2"
                      >
                        <Download size={16} />
                        Export CSV
                      </button>
                      <button
                        onClick={() => handleExportPDF('product')}
                        className="px-4 py-2 bg-purple-600 text-white rounded-lg text-sm font-medium hover:bg-purple-700 flex items-center gap-2"
                      >
                        <FileText size={16} />
                        Export PDF
                      </button>
                    </div>
                    
                    {/* Product Info Summary */}
                    {(imgData.productType || imgData.targetAudience) && (
                      <div className="bg-gradient-to-r from-orange-50 to-indigo-50 p-5 rounded-xl border border-orange-200">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {imgData.productType && (
                            <div>
                              <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1">Product Type</label>
                              <p className="text-lg font-bold text-slate-800">{imgData.productType}</p>
                            </div>
                          )}
                          {imgData.targetAudience && (
                            <div>
                              <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1">Target Audience</label>
                              <p className="text-lg font-bold text-slate-800">{imgData.targetAudience}</p>
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Popular Tags Section */}
                    {imgData.popularTags && imgData.popularTags.length > 0 && (
                      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                        <div className="flex justify-between items-center mb-4">
                          <label className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-2">
                            <Tag size={16} className={ETSY_ORANGE} />
                            Popular Tags ({imgData.popularTags.length} options)
                          </label>
                          <CopyButton text={imgData.popularTags.join(', ')} label="Copy All" />
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {imgData.popularTags.map((tag: string, i: number) => (
                            <span key={i} className={`px-3 py-1.5 text-sm font-medium rounded-full border ${
                              tag.length > 20 ? 'bg-red-50 border-red-200 text-red-700' : 'bg-orange-50 border-orange-100 text-orange-800'
                            }`}>
                              {tag} {tag.length > 20 && <span className="text-xs">(Too Long!)</span>}
                            </span>
                          ))}
                        </div>
                        <p className="text-xs text-slate-400 mt-3">💡 Tip: Etsy allows exactly 13 tags, max 20 characters each. These are the best options for your product.</p>
                      </div>
                    )}

                    {/* Title Options Section */}
                    {imgData.titleOptions && imgData.titleOptions.length > 0 && (
                      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                        <div className="flex justify-between items-center mb-4">
                          <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Title Options ({imgData.titleOptions.length} variations)</label>
                          <div className="flex gap-2">
                            {imgData.titleOptions.map((_item: string, idx: number) => (
                              <button
                                key={idx}
                                onClick={() => setSelectedTitleIndex(idx)}
                                className={`px-2 py-1 text-xs rounded transition-colors ${
                                  selectedTitleIndex === idx 
                                    ? 'bg-orange-600 text-white' 
                                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                }`}
                              >
                                {idx + 1}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="space-y-3">
                          {imgData.titleOptions.map((title: string, idx: number) => (
                            <div 
                              key={idx} 
                              className={`p-4 rounded-lg border-2 transition-all relative group ${
                                selectedTitleIndex === idx 
                                  ? 'border-orange-400 bg-orange-50' 
                                  : 'border-slate-200 bg-slate-50 hover:border-slate-300'
                              }`}
                            >
                              <div className="flex justify-between items-start gap-3">
                                <textarea 
                                  readOnly 
                                  value={title} 
                                  className={`flex-1 p-2 bg-transparent border-none text-slate-800 font-medium focus:outline-none resize-none ${
                                    selectedTitleIndex === idx ? 'text-orange-900' : ''
                                  }`}
                                  rows={2}
                                />
                                <div className="flex flex-col gap-2">
                                  <span className={`text-xs font-medium px-2 py-1 rounded ${
                                    title.length > 140 ? 'bg-red-100 text-red-600' : 'bg-green-100 text-green-600'
                                  }`}>
                                    {title.length} / 140
                                  </span>
                                  <CopyButton text={title} label="" />
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Description Options Section */}
                    {imgData.descriptionOptions && imgData.descriptionOptions.length > 0 && (
                      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                        <div className="flex justify-between items-center mb-4 border-b border-slate-100 pb-3">
                          <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Description Options ({imgData.descriptionOptions.length} variations)</label>
                          <div className="flex gap-2 items-center">
                            {imgData.descriptionOptions.map((_item: any, idx: number) => (
                              <button
                                key={idx}
                                onClick={() => setSelectedDescIndex(idx)}
                                className={`px-3 py-1 text-xs rounded transition-colors ${
                                  selectedDescIndex === idx 
                                    ? 'bg-orange-600 text-white' 
                                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                }`}
                              >
                                Version {idx + 1}
                              </button>
                            ))}
                            <CopyButton text={getFullDescription(selectedDescIndex)} label="Copy Selected" />
                          </div>
                        </div>
                        
                        {imgData.descriptionOptions[selectedDescIndex] && (
                          <div className="space-y-6 text-sm text-slate-700">
                            {/* Intro */}
                            <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                              <div className="flex items-center gap-2 mb-2 text-indigo-600 font-semibold text-xs uppercase">
                                <Sparkles size={14} /> Product Introduction
                              </div>
                              <p className="leading-relaxed whitespace-pre-wrap">{imgData.descriptionOptions[selectedDescIndex].intro}</p>
                            </div>

                            {/* Why You Will Love It */}
                            {imgData.descriptionOptions[selectedDescIndex].whyLoveIt && imgData.descriptionOptions[selectedDescIndex].whyLoveIt.length > 0 && (
                              <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                                <div className="flex items-center gap-2 mb-3 text-green-600 font-semibold text-xs uppercase">
                                  <Check size={14} /> Why You'll Love It
                                </div>
                                <ul className="space-y-2">
                                  {imgData.descriptionOptions[selectedDescIndex].whyLoveIt.map((item: string, idx: number) => (
                                    <li key={idx} className="flex items-start gap-2">
                                      <span className="block w-1.5 h-1.5 mt-1.5 bg-green-400 rounded-full shrink-0"></span>
                                      <span className="leading-relaxed">{item}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}

                            {/* Product Features */}
                            {imgData.descriptionOptions[selectedDescIndex].productFeatures && imgData.descriptionOptions[selectedDescIndex].productFeatures.length > 0 && (
                              <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                                <div className="flex items-center gap-2 mb-3 text-blue-600 font-semibold text-xs uppercase">
                                  <Award size={14} /> Product Features
                                </div>
                                <ul className="space-y-2">
                                  {imgData.descriptionOptions[selectedDescIndex].productFeatures.map((feature: string, idx: number) => (
                                    <li key={idx} className="flex items-start gap-2">
                                      <span className="block w-1.5 h-1.5 mt-1.5 bg-blue-400 rounded-full shrink-0"></span>
                                      <span className="leading-relaxed">{feature}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}

                            {/* Care Instructions */}
                            {imgData.descriptionOptions[selectedDescIndex].careInstructions && imgData.descriptionOptions[selectedDescIndex].careInstructions.length > 0 && (
                              <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                                <div className="flex items-center gap-2 mb-3 text-purple-600 font-semibold text-xs uppercase">
                                  <List size={14} /> Care Instructions
                                </div>
                                <ul className="space-y-2">
                                  {imgData.descriptionOptions[selectedDescIndex].careInstructions.map((instruction: string, idx: number) => (
                                    <li key={idx} className="flex items-start gap-2">
                                      <span className="block w-1.5 h-1.5 mt-1.5 bg-purple-400 rounded-full shrink-0"></span>
                                      <span className="leading-relaxed">{instruction}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}

                            {/* Perfect For */}
                            {imgData.descriptionOptions[selectedDescIndex].perfectFor && imgData.descriptionOptions[selectedDescIndex].perfectFor.length > 0 && (
                              <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                                <div className="flex items-center gap-2 mb-3 text-orange-600 font-semibold text-xs uppercase">
                                  <ShoppingBag size={14} /> Perfect For
                                </div>
                                <ul className="space-y-2">
                                  {imgData.descriptionOptions[selectedDescIndex].perfectFor.map((item: string, idx: number) => (
                                    <li key={idx} className="flex items-start gap-2">
                                      <span className="block w-1.5 h-1.5 mt-1.5 bg-orange-400 rounded-full shrink-0"></span>
                                      <span className="leading-relaxed">{item}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}

                            {/* Shipping Info */}
                            {imgData.descriptionOptions[selectedDescIndex].shippingInfo && (
                              <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                                <div className="flex items-center gap-2 mb-2 text-teal-600 font-semibold text-xs uppercase">
                                  <ExternalLink size={14} /> Shipping & Delivery
                                </div>
                                <p className="leading-relaxed whitespace-pre-wrap">{imgData.descriptionOptions[selectedDescIndex].shippingInfo}</p>
                              </div>
                            )}

                            {/* Keyword Block */}
                            {imgData.descriptionOptions[selectedDescIndex].keywordBlock && (
                              <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 border-dashed">
                                <div className="flex items-center gap-2 mb-2 text-slate-400 font-semibold text-xs uppercase">
                                  <Tag size={14} /> Keyword Enriched Paragraph
                                </div>
                                <p className="text-slate-500 text-xs leading-relaxed whitespace-pre-wrap">{imgData.descriptionOptions[selectedDescIndex].keywordBlock}</p>
                              </div>
                            )}

                            {/* Policy Note */}
                            {imgData.descriptionOptions[selectedDescIndex].policyNote && (
                              <div className="bg-amber-50 p-4 rounded-lg border border-amber-200">
                                <div className="flex items-center gap-2 mb-2 text-amber-700 font-semibold text-xs uppercase">
                                  <AlertCircle size={14} /> Important Note
                                </div>
                                <p className="text-amber-800 text-xs leading-relaxed whitespace-pre-wrap">{imgData.descriptionOptions[selectedDescIndex].policyNote}</p>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Presentation Ideas Section */}
                    {imgData.presentationIdeas && imgData.presentationIdeas.length > 0 && (
                      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                        <div className="flex justify-between items-center mb-4">
                          <label className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-2">
                            <Camera size={16} className={ETSY_ORANGE} />
                            Presentation Ideas ({imgData.presentationIdeas.length} suggestions)
                          </label>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {imgData.presentationIdeas.map((idea: string, idx: number) => (
                            <div key={idx} className="p-4 bg-gradient-to-br from-slate-50 to-orange-50 rounded-lg border border-slate-200 hover:border-orange-300 transition-colors">
                              <div className="flex items-start gap-3">
                                <div className="w-6 h-6 rounded-full bg-orange-100 flex items-center justify-center flex-shrink-0 mt-0.5">
                                  <span className="text-xs font-bold text-orange-600">{idx + 1}</span>
                                </div>
                                <p className="text-sm text-slate-700 leading-relaxed">{idea}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    
                    {/* Attributes & Category */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {imgData.category && (
                        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                          <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-2">Suggested Category</label>
                          <p className="text-sm font-medium text-slate-800 flex items-center gap-2">
                            <List size={16} className="text-slate-400" />
                            {imgData.category}
                          </p>
                        </div>
                      )}
                      {imgData.attributes && imgData.attributes.length > 0 && (
                        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                          <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-2">Detected Attributes</label>
                          <div className="flex flex-wrap gap-2">
                            {imgData.attributes.map((attr: string, i: number) => (
                              <span key={i} className="text-xs bg-slate-100 text-slate-600 px-2 py-1 rounded border border-slate-200">
                                {attr}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ================== COMPARISON TAB ================== */}
        {activeTab === 'compare' && (
          <div className="animate-in fade-in duration-500">
            <div className="max-w-6xl mx-auto">
              <h1 className={`text-3xl font-extrabold mb-2 text-center ${
                darkMode ? 'text-slate-100' : 'text-slate-900'
              }`}>
                Compare <span className={ETSY_ORANGE}>Analyses</span>
              </h1>
              <p className={`mb-8 text-center ${
                darkMode ? 'text-slate-400' : 'text-slate-500'
              }`}>
                Compare up to 5 keyword or product analyses side-by-side. Go to <strong>History</strong> tab to add items.
              </p>

              {comparisonItems.length === 0 ? (
                <div className={`p-12 rounded-xl border shadow-sm text-center ${
                  darkMode ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'
                }`}>
                  <GitCompare size={48} className={`mx-auto mb-4 ${
                    darkMode ? 'text-slate-500' : 'text-slate-400'
                  }`} />
                  <p className={`mb-4 ${
                    darkMode ? 'text-slate-300' : 'text-slate-500'
                  }`}>No items selected for comparison</p>
                  <p className={`text-sm mb-6 ${
                    darkMode ? 'text-slate-400' : 'text-slate-400'
                  }`}>
                    Go to <strong>History</strong> tab and click the <strong>+</strong> button on any analysis to add it here
                  </p>
                  <button
                    onClick={() => setActiveTab('history')}
                    className="px-6 py-3 bg-orange-600 text-white rounded-lg font-medium hover:bg-orange-700 flex items-center gap-2 mx-auto"
                  >
                    <History size={18} />
                    Go to History
                  </button>
                </div>
              ) : (
                <div className="space-y-6">
                  <div className={`flex justify-between items-center p-4 rounded-lg ${
                    darkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'
                  } border`}>
                    <div>
                      <p className={`text-sm font-medium ${
                        darkMode ? 'text-slate-300' : 'text-slate-600'
                      }`}>
                        Comparing <strong>{comparisonItems.length}</strong> {comparisonItems.length === 1 ? 'item' : 'items'}
                      </p>
                      {comparisonItems.length < 5 && (
                        <p className={`text-xs mt-1 ${
                          darkMode ? 'text-slate-400' : 'text-slate-500'
                        }`}>
                          You can add {5 - comparisonItems.length} more
                        </p>
                      )}
                    </div>
                    <button
                      onClick={() => setComparisonItems([])}
                      className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700 flex items-center gap-2"
                    >
                      <X size={16} />
                      Clear All
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {comparisonItems.map((item) => (
                      <div key={item.id} className={`p-4 rounded-xl border shadow-sm relative ${
                        darkMode ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'
                      }`}>
                        <button
                          onClick={() => handleRemoveFromComparison(item.id)}
                          className={`absolute top-2 right-2 p-1 rounded-lg transition-colors ${
                            darkMode 
                              ? 'text-slate-400 hover:text-red-400 hover:bg-slate-700' 
                              : 'text-slate-400 hover:text-red-600 hover:bg-slate-50'
                          }`}
                          title="Remove from comparison"
                        >
                          <X size={16} />
                        </button>
                        <div className="flex items-center gap-2 mb-3">
                          <span className={`px-2 py-1 rounded text-xs font-medium ${
                            item.type === 'keyword' 
                              ? darkMode ? 'bg-blue-900/50 text-blue-300' : 'bg-blue-100 text-blue-700'
                              : darkMode ? 'bg-green-900/50 text-green-300' : 'bg-green-100 text-green-700'
                          }`}>
                            {item.type}
                          </span>
                          {item.favorite && <Star size={14} className="text-yellow-500 fill-yellow-500" />}
                        </div>
                        <h3 className={`font-bold mb-3 pr-6 ${
                          darkMode ? 'text-slate-100' : 'text-slate-900'
                        }`}>
                          {item.keyword || item.productType}
                        </h3>
                        {item.type === 'keyword' && item.data && (
                          <div className={`space-y-2 text-sm ${
                            darkMode ? 'text-slate-300' : 'text-slate-600'
                          }`}>
                            <div className="flex justify-between items-center p-2 rounded bg-slate-50 dark:bg-slate-700">
                              <span className="font-medium">Score:</span>
                              <span className={`font-bold ${
                                item.data.score > 70 ? 'text-green-600' :
                                item.data.score > 40 ? 'text-yellow-600' : 'text-red-600'
                              }`}>
                                {item.data.score}/100
                              </span>
                            </div>
                            <div className="flex justify-between items-center p-2 rounded bg-slate-50 dark:bg-slate-700">
                              <span className="font-medium">Volume:</span>
                              <span className="font-semibold">{item.data.searchVolumeLabel}</span>
                            </div>
                            <div className="flex justify-between items-center p-2 rounded bg-slate-50 dark:bg-slate-700">
                              <span className="font-medium">Competition:</span>
                              <span className="font-semibold">{item.data.competitionLabel}</span>
                            </div>
                            {item.data.priceAnalysis && (
                              <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-700">
                                <p className={`text-xs font-medium mb-2 ${
                                  darkMode ? 'text-slate-400' : 'text-slate-500'
                                }`}>Price Range</p>
                                <p className="font-bold text-orange-600">
                                  {item.data.priceAnalysis.priceRange || 'N/A'}
                                </p>
                              </div>
                            )}
                          </div>
                        )}
                        {item.type === 'product' && (
                          <div className={`space-y-2 text-sm ${
                            darkMode ? 'text-slate-300' : 'text-slate-600'
                          }`}>
                            <div className="flex justify-between items-center p-2 rounded bg-slate-50 dark:bg-slate-700">
                              <span className="font-medium">Type:</span>
                              <span className="font-semibold">{item.productType}</span>
                            </div>
                            {item.data?.targetAudience && (
                              <div className="flex justify-between items-center p-2 rounded bg-slate-50 dark:bg-slate-700">
                                <span className="font-medium">Audience:</span>
                                <span className="font-semibold text-xs">{item.data.targetAudience}</span>
                              </div>
                            )}
                            {item.data?.popularTags && (
                              <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-700">
                                <p className={`text-xs font-medium mb-2 ${
                                  darkMode ? 'text-slate-400' : 'text-slate-500'
                                }`}>Tags ({item.data.popularTags.length})</p>
                                <div className="flex flex-wrap gap-1">
                                  {item.data.popularTags.slice(0, 5).map((tag: string, idx: number) => (
                                    <span key={idx} className={`px-2 py-1 rounded text-xs ${
                                      darkMode 
                                        ? 'bg-slate-700 text-slate-300' 
                                        : 'bg-slate-100 text-slate-600'
                                    }`}>
                                      {tag}
                                    </span>
                                  ))}
                                  {item.data.popularTags.length > 5 && (
                                    <span className={`px-2 py-1 rounded text-xs ${
                                      darkMode ? 'text-slate-400' : 'text-slate-500'
                                    }`}>
                                      +{item.data.popularTags.length - 5}
                                    </span>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                        {item.notes && (
                          <div className={`mt-3 pt-3 border-t border-slate-200 dark:border-slate-700`}>
                            <p className={`text-xs font-medium mb-1 ${
                              darkMode ? 'text-slate-400' : 'text-slate-500'
                            }`}>Notes</p>
                            <p className={`text-xs italic ${
                              darkMode ? 'text-slate-400' : 'text-slate-600'
                            }`}>{item.notes}</p>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================== HISTORY TAB ================== */}
        {activeTab === 'history' && (
          <div className="animate-in fade-in duration-500">
            <div className="max-w-6xl mx-auto">
              <h1 className="text-3xl font-extrabold text-slate-900 mb-2 text-center">
                Analysis <span className={ETSY_ORANGE}>History</span>
              </h1>
              <p className="text-slate-500 mb-8 text-center">
                View and manage your saved analyses.
              </p>

              {/* Filters */}
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm mb-6">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <input
                    type="text"
                    placeholder="Search..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-orange-500"
                  />
                  <select
                    value={filterType}
                    onChange={(e) => setFilterType(e.target.value as any)}
                    className="px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-orange-500"
                  >
                    <option value="all">All Types</option>
                    <option value="keyword">Keywords</option>
                    <option value="product">Products</option>
                  </select>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      placeholder="Min Score"
                      value={filterScoreMin}
                      onChange={(e) => setFilterScoreMin(Number(e.target.value))}
                      className="px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-orange-500 w-full"
                    />
                    <input
                      type="number"
                      placeholder="Max Score"
                      value={filterScoreMax}
                      onChange={(e) => setFilterScoreMax(Number(e.target.value))}
                      className="px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-orange-500 w-full"
                    />
                  </div>
                  <button
                    onClick={() => {
                      setSearchQuery('');
                      setFilterType('all');
                      setFilterScoreMin(0);
                      setFilterScoreMax(100);
                      setSelectedTags([]);
                    }}
                    className="px-4 py-2 bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200 flex items-center justify-center gap-2"
                  >
                    <X size={16} />
                    Clear
                  </button>
                </div>
                {allTags.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {allTags.map(tag => (
                      <button
                        key={tag}
                        onClick={() => {
                          if (selectedTags.includes(tag)) {
                            setSelectedTags(selectedTags.filter(t => t !== tag));
                          } else {
                            setSelectedTags([...selectedTags, tag]);
                          }
                        }}
                        className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                          selectedTags.includes(tag)
                            ? 'bg-orange-600 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Analyses List */}
              <div className="space-y-4">
                {filteredAnalyses.length === 0 ? (
                  <div className="bg-white p-12 rounded-xl border border-slate-200 shadow-sm text-center">
                    <History size={48} className="mx-auto mb-4 text-slate-400" />
                    <p className="text-slate-500">No analyses found</p>
                  </div>
                ) : (
                  filteredAnalyses.map((analysis) => (
                    <div key={analysis.id} className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                      <div className="flex justify-between items-start">
                        <div className="flex-1">
                          <div className="flex items-center gap-3 mb-2">
                            <h3 className="text-lg font-bold text-slate-900">
                              {analysis.keyword || analysis.productType}
                            </h3>
                            <span className={`px-2 py-1 rounded text-xs font-medium ${
                              analysis.type === 'keyword' ? 'bg-blue-100 text-blue-700' : 'bg-green-100 text-green-700'
                            }`}>
                              {analysis.type}
                            </span>
                            {analysis.favorite && <Star size={16} className="text-yellow-500 fill-yellow-500" />}
                          </div>
                          {analysis.type === 'keyword' && analysis.data && (
                            <div className="flex gap-4 text-sm text-slate-600 mb-2">
                              <span>Score: <strong>{analysis.data.score}/100</strong></span>
                              <span>Volume: <strong>{analysis.data.searchVolumeLabel}</strong></span>
                              <span>Competition: <strong>{analysis.data.competitionLabel}</strong></span>
                            </div>
                          )}
                          {analysis.notes && (
                            <p className="text-sm text-slate-500 mb-2">{analysis.notes}</p>
                          )}
                          {analysis.tags && analysis.tags.length > 0 && (
                            <div className="flex flex-wrap gap-2 mb-2">
                              {analysis.tags.map(tag => (
                                <span key={tag} className="px-2 py-1 bg-slate-100 text-slate-600 rounded text-xs">
                                  {tag}
                                </span>
                              ))}
                            </div>
                          )}
                          <p className="text-xs text-slate-400">
                            {new Date(analysis.timestamp).toLocaleString()}
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <button
                            onClick={() => handleToggleFavorite(analysis.id)}
                            className="p-2 hover:bg-slate-100 rounded-lg"
                            title="Toggle favorite"
                          >
                            {analysis.favorite ? (
                              <Star size={18} className="text-yellow-500 fill-yellow-500" />
                            ) : (
                              <StarOff size={18} className="text-slate-400" />
                            )}
                          </button>
                          <button
                            onClick={() => handleEditAnalysis(analysis)}
                            className="p-2 hover:bg-slate-100 rounded-lg"
                            title="Edit"
                          >
                            <Edit size={18} className="text-slate-400" />
                          </button>
                          {comparisonItems.length < 5 && (
                            <button
                              onClick={() => handleAddToComparison(analysis)}
                              className="p-2 hover:bg-slate-100 rounded-lg"
                              title="Add to comparison"
                            >
                              <Plus size={18} className="text-slate-400" />
                            </button>
                          )}
                          <button
                            onClick={() => handleDeleteAnalysis(analysis.id)}
                            className="p-2 hover:bg-red-50 rounded-lg"
                            title="Delete"
                          >
                            <Trash2 size={18} className="text-red-400" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* ================== DASHBOARD TAB ================== */}
        {activeTab === 'dashboard' && (
          <div className="animate-in fade-in duration-500">
            <div className="max-w-6xl mx-auto">
              <h1 className="text-3xl font-extrabold text-slate-900 mb-2 text-center">
                <span className={ETSY_ORANGE}>Dashboard</span>
              </h1>
              <p className="text-slate-500 mb-8 text-center">
                Overview of your analyses and performance metrics.
              </p>

              {/* Stats Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
                <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-sm font-medium text-slate-500">Total Analyses</h3>
                    <BarChart2 className="text-blue-500" size={20} />
                  </div>
                  <p className="text-3xl font-bold text-slate-900">{dashboardStats.totalAnalyses}</p>
                </div>
                <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-sm font-medium text-slate-500">Keyword Analyses</h3>
                    <Search className="text-blue-500" size={20} />
                  </div>
                  <p className="text-3xl font-bold text-blue-600">{dashboardStats.keywordAnalyses}</p>
                </div>
                <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-sm font-medium text-slate-500">Product Analyses</h3>
                    <Camera className="text-green-500" size={20} />
                  </div>
                  <p className="text-3xl font-bold text-green-600">{dashboardStats.productAnalyses}</p>
                </div>
                <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-sm font-medium text-slate-500">Favorites</h3>
                    <Star className="text-yellow-500" size={20} />
                  </div>
                  <p className="text-3xl font-bold text-yellow-600">{dashboardStats.favorites}</p>
                </div>
              </div>

              {/* Average Score */}
              {dashboardStats.keywordAnalyses > 0 && (
                <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm mb-8">
                  <h3 className="text-lg font-bold text-slate-900 mb-4">Average Keyword Score</h3>
                  <div className="flex items-center gap-4">
                    <div className="text-4xl font-bold text-orange-600">
                      {Math.round(dashboardStats.avgScore)}
                    </div>
                    <div className="flex-1 bg-slate-200 rounded-full h-4">
                      <div
                        className="bg-orange-600 h-4 rounded-full transition-all"
                        style={{ width: `${dashboardStats.avgScore}%` }}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Recent Activity */}
              <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                <h3 className="text-lg font-bold text-slate-900 mb-4">Recent Activity</h3>
                <div className="space-y-3">
                  {savedAnalyses.slice(0, 10).map((analysis) => (
                    <div key={analysis.id} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                      <div>
                        <p className="font-medium text-slate-900">
                          {analysis.keyword || analysis.productType}
                        </p>
                        <p className="text-xs text-slate-500">
                          {new Date(analysis.timestamp).toLocaleString()}
                        </p>
                      </div>
                      <span className={`px-2 py-1 rounded text-xs font-medium ${
                        analysis.type === 'keyword' ? 'bg-blue-100 text-blue-700' : 'bg-green-100 text-green-700'
                      }`}>
                        {analysis.type}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

      </main>

      {/* Delete Confirmation Modal */}
      {deleteConfirm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className={`rounded-xl shadow-2xl max-w-md w-full animate-in zoom-in-95 duration-200 ${
            darkMode ? 'bg-slate-800' : 'bg-white'
          }`}>
            <div className="p-6">
              <div className="flex items-center gap-4 mb-4">
                <div className={`p-3 rounded-full ${
                  darkMode ? 'bg-red-900/50' : 'bg-red-100'
                }`}>
                  <AlertCircle size={24} className="text-red-600" />
                </div>
                <div className="flex-1">
                  <h3 className={`text-lg font-bold mb-1 ${
                    darkMode ? 'text-slate-100' : 'text-slate-900'
                  }`}>
                    Delete Analysis
                  </h3>
                  <p className={`${
                    darkMode ? 'text-slate-300' : 'text-slate-600'
                  }`}>
                    Are you sure you want to delete <strong>"{deleteConfirm.name}"</strong>? This action cannot be undone.
                  </p>
                </div>
                <button
                  onClick={() => setDeleteConfirm(null)}
                  className={`p-2 rounded-lg transition-colors ${
                    darkMode ? 'hover:bg-slate-700' : 'hover:bg-slate-100'
                  }`}
                >
                  <X size={20} className={darkMode ? 'text-slate-300' : 'text-slate-600'} />
                </button>
              </div>
              <div className="flex gap-3 mt-6">
                <button
                  onClick={() => setDeleteConfirm(null)}
                  className={`flex-1 py-3 rounded-lg font-medium transition-colors ${
                    darkMode 
                      ? 'bg-slate-700 text-slate-200 hover:bg-slate-600' 
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Cancel
                </button>
                <button
                  onClick={confirmDelete}
                  className="flex-1 py-3 rounded-lg font-medium bg-red-600 text-white hover:bg-red-700 transition-colors"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toast Modal */}
      {toastMessage && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className={`rounded-xl shadow-2xl max-w-md w-full animate-in zoom-in-95 duration-200 ${
            toastType === 'success' ? 'bg-green-600' :
            toastType === 'error' ? 'bg-red-600' :
            'bg-blue-600'
          } text-white`}>
            <div className="p-6">
              <div className="flex items-center gap-4 mb-4">
                <div className={`p-3 rounded-full ${
                  toastType === 'success' ? 'bg-green-700' :
                  toastType === 'error' ? 'bg-red-700' :
                  'bg-blue-700'
                }`}>
                  {toastType === 'success' && <Check size={24} />}
                  {toastType === 'error' && <AlertCircle size={24} />}
                  {toastType === 'info' && <Sparkles size={24} />}
                </div>
                <div className="flex-1">
                  <h3 className="text-lg font-bold mb-1">
                    {toastType === 'success' ? 'Success' :
                     toastType === 'error' ? 'Error' :
                     'Information'}
                  </h3>
                  <p className="text-white/90">{toastMessage}</p>
                </div>
                <button
                  onClick={() => setToastMessage(null)}
                  className="p-2 hover:bg-white/20 rounded-lg transition-colors"
                >
                  <X size={20} />
                </button>
              </div>
              <button
                onClick={() => setToastMessage(null)}
                className={`w-full py-3 rounded-lg font-medium transition-colors ${
                  toastType === 'success' ? 'bg-green-700 hover:bg-green-800' :
                  toastType === 'error' ? 'bg-red-700 hover:bg-red-800' :
                  'bg-blue-700 hover:bg-blue-800'
                }`}
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editingAnalysisId && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className={`rounded-xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto ${
            darkMode ? 'bg-slate-800' : 'bg-white'
          }`}>
            <div className={`p-6 border-b flex justify-between items-center ${
              darkMode ? 'border-slate-700' : 'border-slate-200'
            }`}>
              <h2 className={`text-xl font-bold ${
                darkMode ? 'text-slate-100' : 'text-slate-900'
              }`}>Save Analysis with Notes</h2>
              <button
                onClick={() => setEditingAnalysisId(null)}
                className={`p-2 rounded-lg ${
                  darkMode ? 'hover:bg-slate-700' : 'hover:bg-slate-100'
                }`}
              >
                <X size={20} className={darkMode ? 'text-slate-300' : 'text-slate-600'} />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className={`block text-sm font-medium mb-2 ${
                  darkMode ? 'text-slate-300' : 'text-slate-700'
                }`}>Notes (Optional)</label>
                <textarea
                  value={editingNotes}
                  onChange={(e) => setEditingNotes(e.target.value)}
                  className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:border-orange-500 ${
                    darkMode 
                      ? 'bg-slate-700 border-slate-600 text-slate-100 placeholder-slate-400' 
                      : 'bg-white border-slate-200 text-slate-900'
                  }`}
                  rows={4}
                  placeholder="Add notes about this analysis..."
                />
              </div>
              <div>
                <label className={`block text-sm font-medium mb-2 ${
                  darkMode ? 'text-slate-300' : 'text-slate-700'
                }`}>Tags (Optional)</label>
                <div className="flex flex-wrap gap-2 mb-2">
                  {editingTags.map((tag, idx) => (
                    <span key={idx} className={`px-3 py-1 rounded-full text-sm flex items-center gap-2 ${
                      darkMode 
                        ? 'bg-orange-900/50 text-orange-300' 
                        : 'bg-orange-100 text-orange-800'
                    }`}>
                      {tag}
                      <button
                        onClick={() => setEditingTags(editingTags.filter((_, i) => i !== idx))}
                        className="hover:text-red-600"
                      >
                        <X size={14} />
                      </button>
                    </span>
                  ))}
                </div>
                <input
                  type="text"
                  placeholder="Add tag and press Enter"
                  className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:border-orange-500 ${
                    darkMode 
                      ? 'bg-slate-700 border-slate-600 text-slate-100 placeholder-slate-400' 
                      : 'bg-white border-slate-200 text-slate-900'
                  }`}
                  onKeyPress={(e) => {
                    if (e.key === 'Enter') {
                      const input = e.currentTarget;
                      if (input.value.trim() && !editingTags.includes(input.value.trim())) {
                        setEditingTags([...editingTags, input.value.trim()]);
                        input.value = '';
                      }
                    }
                  }}
                />
              </div>
              <div className="flex gap-2 justify-end">
                <button
                  onClick={() => setEditingAnalysisId(null)}
                  className={`px-4 py-2 rounded-lg ${
                    darkMode 
                      ? 'bg-slate-700 text-slate-300 hover:bg-slate-600' 
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    handleSaveEdit();
                    showToast('Analysis saved successfully!', 'success');
                  }}
                  className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700"
                >
                  Save Analysis
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
