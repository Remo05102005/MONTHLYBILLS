import { format } from 'date-fns';

/**
 * Generate month_year path from date
 * @param {Date|string} date - Date object or ISO string
 * @returns {string} Month year path in format "MM_YYYY"
 */
export const getMonthYearPath = (date) => {
  try {
    const dateObj = typeof date === 'string' ? new Date(date) : date;
    if (isNaN(dateObj.getTime())) {
      throw new Error('Invalid date provided');
    }
    return format(dateObj, 'MM_yyyy');
  } catch (error) {
    console.error('Error generating month year path:', error);
    throw new Error('Invalid date provided for path generation');
  }
};

/**
 * Get all month paths for a date range
 * @param {Date} startDate - Start date
 * @param {Date} endDate - End date
 * @returns {string[]} Array of month year paths
 */
export const getMonthPathsInRange = (startDate, endDate) => {
  try {
    if (!(startDate instanceof Date) || !(endDate instanceof Date)) {
      throw new Error('Invalid date objects provided');
    }
    
    if (startDate > endDate) {
      throw new Error('Start date cannot be after end date');
    }
    
    const paths = [];
    const current = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
    const end = new Date(endDate.getFullYear(), endDate.getMonth(), 1);
    
    while (current <= end) {
      paths.push(format(current, 'MM_yyyy'));
      current.setMonth(current.getMonth() + 1);
    }
    
    return paths;
  } catch (error) {
    console.error('Error generating month paths for range:', error);
    throw error;
  }
};
