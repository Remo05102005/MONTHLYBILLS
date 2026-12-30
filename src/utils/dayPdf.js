import { format, parseISO } from 'date-fns';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

// Load this file with import(), because the PDF library is large.

// 'yyyy-MM-dd' as a day here, and not as midnight in London.
const toDay = (date) => (typeof date === 'string' ? parseISO(date) : date);

/** The PDF of one day of Home's list, ready for the preview: { doc, fileName, title, text }. */
export default function dayPdf(day) {
  // Create new PDF document
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.width;
  const pageHeight = doc.internal.pageSize.height;
  const margin = 20;
  
  // Helper function to format numbers
  const formatInt = (num) => {
    return Math.round(Number(num)).toLocaleString('en-IN', { maximumFractionDigits: 0, minimumFractionDigits: 0 });
  };
  
  // Helper function to add section title
  const addSectionTitle = (title, y) => {
    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42); // Deep navy
    doc.setFont('helvetica', 'bold');
    doc.text(title, margin, y);
    
    // Add underline
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(1);
    doc.line(margin, y + 2, margin + 80, y + 2);
    doc.setDrawColor(59, 130, 246); // Blue accent
    doc.setLineWidth(2);
    doc.line(margin, y + 4, margin + 80, y + 4);
    
    return y + 15;
  };
  
  let currentY = 30;
  
  // Professional header
  doc.setFontSize(20);
  doc.setTextColor(15, 23, 42); // Deep navy
  doc.setFont('helvetica', 'bold');
  const dateStr = day.date ? format(toDay(day.date), 'dd MMM yyyy') : 'Unknown Date';
  doc.text(`Daily Transaction Summary`, pageWidth / 2, currentY, { align: 'center' });
  currentY += 8;
  doc.setFontSize(14);
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'normal');
  doc.text(dateStr, pageWidth / 2, currentY, { align: 'center' });
  currentY += 20;
  
  // Summary section with professional table
  currentY = addSectionTitle('SUMMARY', currentY);
  
  const income = Math.round(Number(day.dayIncome));
  const expense = Math.round(Number(day.dayExpense));
  const balance = income - expense;
  
  const summaryData = [
    ['Total Income', formatInt(income)],
    ['Total Expenses', formatInt(expense)],
    ['Net Balance', formatInt(balance)],
    ['Total Transactions', day.transactions.length.toString()],
  ];
  
  autoTable(doc, {
    startY: currentY,
    head: [['Metric', 'Value']],
    body: summaryData,
    theme: 'grid',
    headStyles: { 
      fillColor: [15, 23, 42], // Deep navy
      textColor: [255, 255, 255],
      fontSize: 11,
      fontStyle: 'bold',
      halign: 'center'
    },
    styles: { 
      fontSize: 10,
      cellPadding: 6,
      textColor: [15, 23, 42]
    },
    columnStyles: { 
      0: { halign: 'left', fontStyle: 'bold' },
      1: { halign: 'right', fontStyle: 'bold' }
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252] // Light gray
    },
    margin: { left: margin, right: margin },
    tableLineColor: [226, 232, 240],
    tableLineWidth: 0.5
  });
  
  currentY = doc.lastAutoTable.finalY + 15;
  
  // Transactions section with professional table
  currentY = addSectionTitle('TRANSACTION DETAILS', currentY);
  
  // Prepare transaction data
  const transactionData = day.transactions.map(transaction => {
    const category = transaction.subCategory ? `${transaction.category} - ${transaction.subCategory}` : transaction.category;
    const amount = formatInt(transaction.amount);
    const time = format(new Date(transaction.date), 'HH:mm');
    const type = transaction.type.charAt(0).toUpperCase() + transaction.type.slice(1);
    const description = transaction.description || '';
    
    return [
      time,
      category,
      type,
      amount,
      description
    ];
  });
  
  autoTable(doc, {
    startY: currentY,
    head: [['Time', 'Category', 'Type', 'Amount', 'Description']],
    body: transactionData,
    theme: 'grid',
    headStyles: { 
      fillColor: [59, 130, 246], // Professional blue
      textColor: [255, 255, 255],
      fontSize: 10,
      fontStyle: 'bold',
      halign: 'center'
    },
    styles: { 
      fontSize: 9,
      cellPadding: 5,
      textColor: [15, 23, 42],
      overflow: 'linebreak',
      cellWidth: 'wrap'
    },
    columnStyles: { 
      0: { halign: 'center', cellWidth: 20 }, // Time
      1: { halign: 'left', cellWidth: 50 },   // Category
      2: { halign: 'center', cellWidth: 25 }, // Type
      3: { halign: 'right', cellWidth: 30, fontStyle: 'bold' }, // Amount
      4: { halign: 'left', cellWidth: 45 }    // Description
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252]
    },
    margin: { left: margin, right: margin },
    tableLineColor: [226, 232, 240],
    tableLineWidth: 0.5,
    didParseCell: function(data) {
      // Color code amounts based on transaction type
      if (data.column.index === 3) { // Amount column
        const transaction = day.transactions[data.row.index];
        if (transaction.type === 'income') {
          data.cell.styles.textColor = [46, 204, 113]; // Green
        } else {
          data.cell.styles.textColor = [239, 68, 68]; // Red
        }
      }
      // Color code transaction type
      if (data.column.index === 2) { // Type column
        const transaction = day.transactions[data.row.index];
        if (transaction.type === 'income') {
          data.cell.styles.textColor = [46, 204, 113]; // Green
        } else {
          data.cell.styles.textColor = [239, 68, 68]; // Red
        }
      }
    }
  });
  
  // Professional footer
  const pageCount = doc.internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    
    // Footer line
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.5);
    doc.line(margin, pageHeight - 15, pageWidth - margin, pageHeight - 15);
    
    // Footer text
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.text(`Generated on: ${format(new Date(), 'dd MMM yyyy HH:mm')}`, margin, pageHeight - 5);
    doc.text('Common Man', pageWidth / 2, pageHeight - 5, { align: 'center' });
    doc.text(`Page ${i} of ${pageCount}`, pageWidth - margin - 20, pageHeight - 5, { align: 'right' });
  }

  return {
    doc,
    fileName: `day-summary-${day.date ? format(toDay(day.date), 'yyyy-MM-dd') : 'unknown'}.pdf`,
    title: `Day Summary - ${dateStr}`,
    text: `Daily transaction summary for ${dateStr}`,
  };
}
