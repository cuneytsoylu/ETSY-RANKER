# EtsyRanker AI - Keyword Research & SEO Tool v2.1.0

A comprehensive Etsy keyword research and SEO analysis tool built with React, Tailwind CSS, and Google Gemini AI.

## 🚀 Installation & Setup Guide

### Step 1: Clone the Repository

```bash
git clone https://github.com/yourusername/etsy-keyword-research-tool.git
cd etsy-keyword-research-tool
```

### Step 2: Install Dependencies

```bash
npm install
```

Bu komut tüm gerekli paketleri (`react`, `tailwindcss`, `recharts`, vb.) yükleyecektir.

### Step 3: Get Your Google Gemini API Key

1. [Google AI Studio](https://makersuite.google.com/app/apikey) veya [Google AI Studio](https://aistudio.google.com/app/apikey) adresine gidin
2. Google hesabınızla giriş yapın
3. "Create API Key" butonuna tıklayın
4. API key'inizi kopyalayın (bir daha gösterilmeyecek, saklayın!)

### Step 4: Create Environment File

```bash
# .env.example dosyasını .env olarak kopyalayın
cp .env.example .env
```

### Step 5: Add Your API Key

`.env` dosyasını bir metin editörü ile açın ve API key'inizi ekleyin:

```env
VITE_GOOGLE_GENAI_API_KEY=paste_your_api_key_here
```

**Örnek:**
```env
VITE_GOOGLE_GENAI_API_KEY=AIzaSyBxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

### Step 6: Run the Application

```bash
npm run dev
```

Tarayıcınızda `http://localhost:5173` adresine gidin (veya terminalde gösterilen adres).

### Step 7: Build for Production (Optional)

Production build oluşturmak için:

```bash
npm run build
```

Build dosyaları `dist/` klasörüne oluşturulacaktır.

## 🔐 Security & Environment Variables

**⚠️ ÖNEMLİ GÜVENLİK NOTLARI:**

1. **`.env` dosyasını ASLA commit etmeyin** - Bu dosya zaten `.gitignore`'da
2. **API key'inizi kimseyle paylaşmayın** - Sadece sizde kalmalı
3. **`.env.example` dosyası template olarak kullanılır** - Gerçek API key içermez
4. Eğer API key'iniz sızdırıldıysa, hemen [Google AI Studio](https://makersuite.google.com/app/apikey)'dan yeni bir key oluşturun ve eskisini silin

## 📋 Prerequisites Checklist

Projeyi çalıştırmadan önce:

- [ ] Node.js 18+ yüklü (`node --version` ile kontrol edin)
- [ ] npm yüklü (`npm --version` ile kontrol edin)
- [ ] Google Gemini API key'iniz var
- [ ] `.env` dosyası oluşturuldu ve API key eklendi

## 🚀 Features

### Core Features
- **Evidence-Based Analysis**: All metrics are derived from actual Etsy search results using Google Search grounding
- **AI-Powered Insights**: Leverages Google Gemini 2.5 Flash with Google Search tool for intelligent analysis
- **Comprehensive Metrics**: Get SEO scores, search volumes, competition levels, and trend data
- **Title Optimization**: AI-generated SEO-optimized titles based on top-performing patterns
- **Competitor Analysis**: View top competitor titles and prices from real Etsy listings
- **Trend Visualization**: Interactive charts showing keyword seasonality
- **Related Keywords**: Discover long-tail keywords with detailed metrics (Volume, CPC, CTR, Competition)
- **Data Source Transparency**: See the actual Etsy URLs used for analysis

### v2.0.0 New Features
- **📊 Data Storage & History**: Save all analyses to localStorage, view history, manage saved items
- **📥 Export Functionality**: Export results as PDF and CSV files
- **⚖️ Comparison Tool**: Compare up to 5 keywords or products side-by-side
- **📦 Bulk Analysis**: Analyze multiple keywords at once from CSV import
- **💰 Price Analysis**: Detailed price range analysis, distribution, and competitive pricing suggestions
- **📝 Template System**: Pre-built description templates for different product categories
- **📈 Performance Tracking**: Track keyword performance over time
- **🏷️ Notes & Tagging**: Add notes and tags to analyses, search and filter
- **⚡ Quick Actions**: One-click Etsy search, bulk copy, quick share
- **🔍 Advanced Filtering**: Filter by score, category, date, tags
- **📊 Dashboard**: Overview statistics, most analyzed keywords, recent activity
- **🌙 Dark Mode**: Full dark mode support with theme toggle
- **⌨️ Keyboard Shortcuts**: Power user shortcuts (Ctrl+S to save, Ctrl+D for dark mode, etc.)

## Tech Stack

- **React 18** with TypeScript
- **Tailwind CSS** for styling (Orange/Slate color palette)
- **Recharts** for data visualization
- **Google Gemini API** (@google/generative-ai)
- **Lucide React** for icons
- **Vite** for build tooling

## 🐛 Troubleshooting

### API Key Hatası
Eğer "API key is required" hatası alıyorsanız:
- `.env` dosyasının proje kök dizininde olduğundan emin olun
- Dosya adının tam olarak `.env` olduğundan emin olun (`.env.txt` değil!)
- API key'in başında/sonunda boşluk olmamalı
- Development server'ı yeniden başlatın (`Ctrl+C` sonra `npm run dev`)

### Port Zaten Kullanılıyor
Eğer port 5173 kullanılıyorsa:
- Vite otomatik olarak bir sonraki port'u kullanacaktır
- Veya `npm run dev -- --port 3000` ile farklı bir port belirtebilirsiniz

### Dependencies Hatası
```bash
# node_modules'ı silip yeniden yükleyin
rm -rf node_modules package-lock.json
npm install
```

## How It Works

1. **Search Constraint**: The AI uses `site:etsy.com` to perform deep scraping simulation
2. **Evidence-Based Calculation**: Metrics are derived from actual search snippets (e.g., "1k+ bought" → volume estimate)
3. **No Hallucinations**: Temperature set to 0.1 for deterministic, analytical outputs
4. **URL Filtering**: Only Etsy URLs from grounding chunks are included in data sources
5. **Structured Output**: Returns JSON with scores, volumes, trends, keywords, titles, and market leaders

## Project Structure

```
src/
├── components/          # React components
│   ├── Header.tsx
│   ├── SearchInput.tsx
│   ├── MetricCards.tsx
│   ├── TitleAnalysis.tsx
│   ├── TrendChart.tsx
│   ├── KeywordTable.tsx
│   └── DataSources.tsx
├── services/           # Business logic
│   └── geminiService.ts
├── types/              # TypeScript types
│   └── index.ts
├── App.tsx             # Main app component
├── main.tsx            # Entry point
└── index.css           # Global styles
```

## Usage

1. Enter a keyword in the search box (e.g., "handmade jewelry", "vintage poster")
2. Click "Analyze" to start the analysis
3. View comprehensive metrics, trends, and insights
4. Review AI-recommended titles and competitor analysis
5. Explore related keywords and data sources

## Important Notes

- The tool requires a valid Google Gemini API key with access to the Google Search grounding feature
- Analysis may take 10-30 seconds depending on API response time
- All data is derived from real Etsy search results, ensuring accuracy
- The tool filters out non-Etsy URLs to maintain data quality

## License

MIT

