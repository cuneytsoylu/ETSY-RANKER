# Quick Setup Guide

## Prerequisites
- Node.js 18+ installed
- Google Gemini API key with access to Google Search grounding feature

## Installation Steps

1. **Navigate to project directory:**
   ```bash
   cd etsy-keyword-research-tool
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Set up environment variables:**
   ```bash
   cp .env.example .env
   ```
   Then edit `.env` and add your Google Gemini API key:
   ```
   VITE_GOOGLE_GENAI_API_KEY=your_actual_api_key_here
   ```

4. **Start development server:**
   ```bash
   npm run dev
   ```

5. **Open in browser:**
   The app will be available at `http://localhost:5173` (or the port shown in terminal)

## Getting Your API Key

1. Visit [Google AI Studio](https://aistudio.google.com/app/apikey)
2. Sign in with your Google account
3. Click "Create API Key"
4. Copy the key and add it to your `.env` file

## Important Notes

- The tool uses `gemini-2.5-flash` model with Google Search grounding
- All searches are constrained to `site:etsy.com` for accurate results
- Analysis may take 10-30 seconds depending on API response time
- Make sure your API key has access to the Google Search tool feature

## Troubleshooting

**Error: "Google Gemini API key is required"**
- Make sure you've created a `.env` file in the project root
- Verify the variable name is exactly `VITE_GOOGLE_GENAI_API_KEY`
- Restart the dev server after adding the key

**Error: "Failed to analyze keyword"**
- Check that your API key is valid
- Verify you have access to the Google Search grounding feature
- Check browser console for detailed error messages

**No data sources showing**
- This is normal if the search didn't return Etsy-specific results
- Try a different keyword that's more specific to Etsy products

