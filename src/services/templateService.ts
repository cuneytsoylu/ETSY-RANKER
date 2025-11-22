// Template service for product description templates

export interface DescriptionTemplate {
  id: string;
  name: string;
  category: string;
  description: string;
  template: {
    intro: string;
    whyLoveIt: string[];
    productFeatures: string[];
    careInstructions: string[];
    perfectFor: string[];
    shippingInfo: string;
    keywordBlock: string;
  };
}

export const templateService = {
  getTemplates(): DescriptionTemplate[] {
    const stored = localStorage.getItem('etsy_templates');
    return stored ? JSON.parse(stored) : getDefaultTemplates();
  },

  saveTemplate(template: DescriptionTemplate): void {
    const templates = this.getTemplates();
    const index = templates.findIndex(t => t.id === template.id);
    if (index !== -1) {
      templates[index] = template;
    } else {
      templates.push(template);
    }
    localStorage.setItem('etsy_templates', JSON.stringify(templates));
  },

  deleteTemplate(id: string): void {
    const templates = this.getTemplates().filter(t => t.id !== id);
    localStorage.setItem('etsy_templates', JSON.stringify(templates));
  },

  getTemplateById(id: string): DescriptionTemplate | null {
    return this.getTemplates().find(t => t.id === id) || null;
  },

  getTemplatesByCategory(category: string): DescriptionTemplate[] {
    return this.getTemplates().filter(t => t.category === category);
  }
};

function getDefaultTemplates(): DescriptionTemplate[] {
  return [
    {
      id: 'rug-template',
      name: 'Rug/Kilim Template',
      category: 'Home & Living',
      description: 'Template for rugs, carpets, and floor coverings',
      template: {
        intro: '🧠 Transform your space with this stunning [product type]. This handcrafted piece brings warmth, style, and character to any room.\n\nEach [product type] tells a story of tradition and craftsmanship, making it more than just a floor covering—it\'s a statement piece that reflects your unique style.',
        whyLoveIt: [
          '🎨 Handcrafted Quality – Made with attention to detail and traditional techniques',
          '🏠 Versatile Design – Complements both modern and traditional interiors',
          '🧼 Easy Care – Simple maintenance keeps it looking beautiful for years',
          '🎁 Perfect Gift – Ideal for housewarmings, weddings, or home decor enthusiasts',
          '✨ Unique Character – Each piece has its own distinct pattern and charm',
          '🌿 Natural Materials – Made with quality, sustainable materials'
        ],
        productFeatures: [
          '🧵 Material: [Specify material]',
          '📏 Sizes Available: [List sizes]',
          '🎨 Colors: [List colors]',
          '🪡 Construction: [Specify construction method]',
          '☁️ Hypoallergenic: Yes'
        ],
        careInstructions: [
          '• Machine washable (max 86°F / 30°C)',
          '• Vacuum with sponge-head attachment',
          '• Spot clean with mild soap',
          '• Do not bleach or tumble dry'
        ],
        perfectFor: [
          '• Living rooms and family spaces',
          '• Bedrooms and cozy corners',
          '• Home offices and studios',
          '• Gift for home decor lovers'
        ],
        shippingInfo: '📦 Made to order, ships within 1 business day\n🚛 Delivered worldwide in 2–4 business days\n📦 Rolled and packed securely',
        keywordBlock: '[Product name], [product type], [style], [material], [size], [color], [use case], [target audience], [benefits], [features]'
      }
    },
    {
      id: 'art-print-template',
      name: 'Art Print Template',
      category: 'Art & Collectibles',
      description: 'Template for art prints, posters, and wall art',
      template: {
        intro: '🎨 Elevate your walls with this stunning [product type]. This carefully curated piece adds personality and style to any space.\n\nPerfect for art lovers and interior design enthusiasts, this [product type] brings color, inspiration, and visual interest to your home or office.',
        whyLoveIt: [
          '🖼️ High-Quality Print – Crisp, vibrant colors that last',
          '🎨 Unique Design – Stand out with one-of-a-kind artwork',
          '📐 Multiple Sizes – Find the perfect fit for your space',
          '🎁 Ready to Frame – Easy to display and customize',
          '✨ Instant Style – Transform any room instantly',
          '💝 Perfect Gift – Ideal for art lovers and decorators'
        ],
        productFeatures: [
          '🖨️ Print Quality: [Specify quality]',
          '📏 Sizes: [List sizes]',
          '🎨 Paper Type: [Specify paper]',
          '🖼️ Framing: [Framing options]'
        ],
        careInstructions: [
          '• Frame behind glass for protection',
          '• Avoid direct sunlight',
          '• Handle with clean hands',
          '• Store flat when not framed'
        ],
        perfectFor: [
          '• Living rooms and bedrooms',
          '• Home offices and studios',
          '• Gift for art collectors',
          '• Interior design projects'
        ],
        shippingInfo: '📦 Ships within 1-2 business days\n🚛 Carefully packaged in protective tube\n📦 Worldwide shipping available',
        keywordBlock: '[Product name], art print, wall art, poster, [style], [theme], [size], framed art, home decor, gift'
      }
    }
  ];
}

