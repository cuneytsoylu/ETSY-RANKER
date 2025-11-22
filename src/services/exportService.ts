// Export service for PDF and CSV generation

export const exportService = {
  // Export keyword analysis to CSV
  exportKeywordToCSV(keyword: string, data: any): void {
    const rows: string[] = [];
    
    // Header
    rows.push('Metric,Value');
    rows.push(`Keyword,${keyword}`);
    rows.push(`Score,${data.score}`);
    rows.push(`Search Volume,${data.searchVolumeLabel}`);
    rows.push(`Competition,${data.competitionLabel}`);
    rows.push('');
    
    // Related Keywords
    rows.push('Related Keywords');
    rows.push('Keyword,Estimated Searches,CTR,Competition');
    if (data.relatedKeywords) {
      data.relatedKeywords.forEach((kw: any) => {
        rows.push(`${kw.keyword},${kw.estimatedSearches},${kw.ctr},${kw.competition}`);
      });
    }
    rows.push('');
    
    // Generated Titles
    rows.push('Generated Titles');
    if (data.generatedTitles) {
      data.generatedTitles.forEach((title: string, idx: number) => {
        rows.push(`Title ${idx + 1},${title}`);
      });
    }
    rows.push('');
    
    // Market Leaders
    rows.push('Market Leaders');
    rows.push('Title,Price,Shop');
    if (data.marketLeaders) {
      data.marketLeaders.forEach((leader: any) => {
        rows.push(`"${leader.title}",${leader.price},${leader.shop || 'Unknown'}`);
      });
    }
    
    const csvContent = rows.join('\n');
    this.downloadFile(csvContent, `${keyword}_analysis.csv`, 'text/csv');
  },

  // Export product analysis to CSV
  exportProductToCSV(productType: string, data: any): void {
    const rows: string[] = [];
    
    rows.push('Product Type,Value');
    rows.push(`Type,${productType}`);
    rows.push(`Target Audience,${data.targetAudience || 'N/A'}`);
    rows.push(`Category,${data.category || 'N/A'}`);
    rows.push('');
    
    // Tags
    rows.push('Tags');
    if (data.popularTags) {
      data.popularTags.forEach((tag: string) => {
        rows.push(tag);
      });
    }
    rows.push('');
    
    // Titles
    rows.push('Title Options');
    if (data.titleOptions) {
      data.titleOptions.forEach((title: string, idx: number) => {
        rows.push(`Title ${idx + 1},"${title}"`);
      });
    }
    
    const csvContent = rows.join('\n');
    this.downloadFile(csvContent, `${productType}_analysis.csv`, 'text/csv');
  },

  // Export to PDF (simplified - using window.print for now)
  exportToPDF(title: string, content: HTMLElement): void {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    
    printWindow.document.write(`
      <html>
        <head>
          <title>${title}</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 20px; }
            h1 { color: #ea580c; }
            table { width: 100%; border-collapse: collapse; margin: 20px 0; }
            th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
            th { background-color: #f97316; color: white; }
          </style>
        </head>
        <body>
          ${content.innerHTML}
        </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.print();
  },

  // Download file helper
  downloadFile(content: string, filename: string, mimeType: string): void {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  },

  // Export multiple analyses to CSV
  exportBulkToCSV(analyses: any[]): void {
    const rows: string[] = [];
    rows.push('Type,Keyword/Product,Score,Search Volume,Competition,Date');
    
    analyses.forEach(analysis => {
      const date = new Date(analysis.timestamp).toLocaleDateString();
      if (analysis.type === 'keyword') {
        rows.push(`Keyword,"${analysis.keyword}",${analysis.data.score || 'N/A'},${analysis.data.searchVolumeLabel || 'N/A'},${analysis.data.competitionLabel || 'N/A'},${date}`);
      } else {
        rows.push(`Product,"${analysis.productType}",N/A,N/A,N/A,${date}`);
      }
    });
    
    const csvContent = rows.join('\n');
    this.downloadFile(csvContent, `bulk_analysis_${Date.now()}.csv`, 'text/csv');
  }
};

