export const THEME = {
  accent: '#147A66',
  ink: '#123B38',
};

export function categoryColor(category: string): string {
  switch (category.trim().toLowerCase()) {
    case 'household':
      return '#147A66';
    case 'grocery':
      return '#6B9152';
    case 'food':
      return '#CC7D45';
    case 'bills':
      return '#5C75B0';
    case 'travel':
      return '#9670A6';
    case 'cats':
      return '#E05A88';
    case 'maintenance':
      return '#8B6548';
    case 'shopping':
      return '#4F8EA8';
    default:
      return '#7A8691';
  }
}
