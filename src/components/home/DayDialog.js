import React from 'react';
import { Box, Typography, Button, Dialog, DialogTitle, DialogContent, DialogActions, Fade, Stack, IconButton } from '@mui/material';
import {
  Share as ShareIcon,
  Close as CloseIcon,
} from '@mui/icons-material';
import { format, parseISO } from 'date-fns';
import { loadOrReload } from '../../utils/lazyPage';
import { countText, isNote } from '../../utils/monthReport';

// 'yyyy-MM-dd' as a day here, and not as midnight in London.
const toDay = (date) => (typeof date === 'string' ? parseISO(date) : date);

/** The records of one day, with a PDF of them. */
const DayDialog = ({ open, day, isMobile, onClose, onPdf, onDone, onError }) => {
  const handleDayShare = async () => {
    if (!day) return;
    
    try {
      // Show loading state
      onDone('Generating PDF...');

      const { default: dayPdf } = await loadOrReload(() => import('../../utils/dayPdf'));
      const preview = dayPdf(day);
      // Show the summary in the preview; download/share happens from there
      onDone(null);
      onPdf(preview);

    } catch (err) {
      console.error('PDF generation error:', err);
      onError(`Failed to generate PDF: ${err.message}`);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="sm"
      fullWidth
      fullScreen={isMobile}
      TransitionComponent={Fade}
      PaperProps={{ 
        sx: { 
          borderRadius: isMobile ? 0 : 3, 
          overflow: 'hidden',
          maxHeight: '90vh'
        } 
      }}
      BackdropProps={{
        onClick: (e) => {
          if (e.target.classList.contains('MuiBackdrop-root')) {
            onClose();
          }
        },
      }}
    >
      <DialogTitle sx={{ 
        display: 'flex', 
        justifyContent: 'space-between', 
        alignItems: 'center',
        pb: 1,
        bgcolor: 'primary.main',
        color: 'white'
      }}>
        <Box>
          <Typography variant="h6" sx={{ fontWeight: 'bold', fontSize: isMobile ? '18px' : '20px' }}>
            {day && day.date && (() => {
              try {
                return format(toDay(day.date), 'dd MMM yyyy');
              } catch (e) {
                return 'Invalid Date';
              }
            })()}
          </Typography>
          <Typography variant="body2" sx={{ opacity: 0.9, fontSize: isMobile ? '12px' : '14px' }}>
            {day && countText(day.transactions)}
          </Typography>
        </Box>
        <IconButton 
          onClick={onClose} 
          sx={{ color: 'white' }}
          size="small"
        >
          <CloseIcon />
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ p: 0, bgcolor: 'background.paper', maxHeight: '75vh', overflow: 'auto' }}>
        <div style={{ 
          background: 'white', 
          padding: isMobile ? '8px' : '16px',
          minHeight: '400px',
          maxWidth: '100%',
          overflow: 'hidden'
        }}>
          {/* Day Summary Header - optimized for any number of transactions */}
          <Box sx={{ 
            textAlign: 'center', 
            mb: day && day.transactions.length > 5 ? 1.5 : 2,
            p: isMobile ? 1.2 : 2,
            bgcolor: 'grey.50',
            borderRadius: 2,
            border: '1px solid #e0e0e0'
          }}>
            <Typography variant="h5" sx={{ 
              fontWeight: 'bold', 
              mb: 1,
              fontSize: isMobile ? '16px' : '18px',
              color: '#1976d2'
            }}>
              {day && day.date && (() => {
                try {
                  return format(toDay(day.date), 'dd MMM yyyy');
                } catch (e) {
                  return 'Invalid Date';
                }
              })()}
            </Typography>

            {/* Compact summary for many transactions, detailed for few */}
            {day && day.transactions.length <= 5 ? (
              <Stack 
                direction={isMobile ? "column" : "row"} 
                spacing={isMobile ? 1 : 2} 
                justifyContent="center" 
                sx={{ mb: 1 }}
              >
                <Box sx={{ textAlign: 'center', minWidth: isMobile ? 'auto' : '70px' }}>
                  <Typography variant="body2" color="text.secondary" sx={{ fontSize: isMobile ? '11px' : '12px' }}>
                    Income
                  </Typography>
                  <Typography variant="h6" color="success.main" sx={{ 
                    fontWeight: 'bold',
                    fontSize: isMobile ? '14px' : '16px'
                  }}>
                    ₹{day && Math.round(Number(day.dayIncome)).toLocaleString('en-IN')}
                  </Typography>
                </Box>
                <Box sx={{ textAlign: 'center', minWidth: isMobile ? 'auto' : '70px' }}>
                  <Typography variant="body2" color="text.secondary" sx={{ fontSize: isMobile ? '11px' : '12px' }}>
                    Expense
                  </Typography>
                  <Typography variant="h6" color="error.main" sx={{ 
                    fontWeight: 'bold',
                    fontSize: isMobile ? '14px' : '16px'
                  }}>
                    ₹{day && Math.round(Number(day.dayExpense)).toLocaleString('en-IN')}
                  </Typography>
                </Box>
                <Box sx={{ textAlign: 'center', minWidth: isMobile ? 'auto' : '70px' }}>
                  <Typography variant="body2" color="text.secondary" sx={{ fontSize: isMobile ? '11px' : '12px' }}>
                    Balance
                  </Typography>
                  <Typography 
                    variant="h6" 
                    sx={{ 
                      fontWeight: 'bold',
                      fontSize: isMobile ? '14px' : '16px',
                      color: day && (day.dayIncome - day.dayExpense) >= 0 ? 'success.main' : 'error.main'
                    }}
                  >
                    ₹{day && Math.round(Number(day.dayIncome - day.dayExpense)).toLocaleString('en-IN')}
                  </Typography>
                </Box>
              </Stack>
            ) : (
              <Box sx={{ textAlign: 'center' }}>
                <Typography variant="body2" color="text.secondary" sx={{ fontSize: isMobile ? '11px' : '12px', mb: 0.5 }}>
                  {day && countText(day.transactions)}
                </Typography>
                <Typography variant="h6" sx={{ 
                  fontWeight: 'bold',
                  fontSize: isMobile ? '14px' : '16px',
                  color: day && (day.dayIncome - day.dayExpense) >= 0 ? 'success.main' : 'error.main'
                }}>
                  Net: ₹{day && Math.round(Number(day.dayIncome - day.dayExpense)).toLocaleString('en-IN')}
                </Typography>
              </Box>
            )}
          </Box>

          {/* Transactions List - optimized for any number of transactions */}
          {day && day.transactions.length > 0 ? (
            <Box sx={{ 
              maxHeight: day.transactions.length > 10 ? '300px' : 'none',
              overflowY: day.transactions.length > 10 ? 'auto' : 'visible'
            }}>
              {day.transactions.map((transaction, index) => (
                <Box
                  key={transaction.id}
                  sx={{
                    p: isMobile ? 1 : 1.5,
                    mb: index < day.transactions.length - 1 ? 0.5 : 0,
                    borderRadius: 1,
                    backgroundColor: index % 2 === 0 ? 'white' : '#fafafa',
                    border: '1px solid #e0e0e0',
                    borderLeft: `3px solid ${isNote(transaction) ? '#ed6c02' : transaction.type === 'income' ? '#4caf50' : '#f44336'}`,
                    minHeight: isMobile ? '60px' : '70px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center'
                  }}
                >
                  {isNote(transaction) && (
                    <>
                      <Typography variant="body2" sx={{ fontSize: isMobile ? '10px' : '11px', color: '#666' }}>
                        {format(new Date(transaction.date), 'HH:mm')} • <b>Note</b>
                      </Typography>
                      <Typography variant="body2" sx={{ fontSize: isMobile ? '13px' : '14px', color: '#333', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                        {transaction.description}
                      </Typography>
                    </>
                  )}

                  {/* Main transaction info - compact layout */}
                  {!isNote(transaction) && <Box sx={{ 
                    display: 'flex', 
                    justifyContent: 'space-between', 
                    alignItems: 'flex-start',
                    width: '100%',
                    mb: 0.3
                  }}>
                    <Box sx={{ flex: 1, minWidth: 0, mr: 1 }}>
                      <Typography variant="body1" sx={{ 
                        fontWeight: 600,
                        fontSize: isMobile ? '13px' : '14px',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        lineHeight: 1.2,
                        color: '#333'
                      }}>
                        {transaction.subCategory ? `${transaction.category} - ${transaction.subCategory}` : transaction.category}
                      </Typography>
                      <Typography variant="body2" color="text.secondary" sx={{ 
                        fontSize: isMobile ? '10px' : '11px',
                        mt: 0.1,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 0.5
                      }}>
                        <span>{format(new Date(transaction.date), 'HH:mm')}</span>
                        <span>•</span>
                        <span style={{ 
                          color: transaction.type === 'income' ? '#4caf50' : '#f44336',
                          fontWeight: 600,
                          textTransform: 'capitalize'
                        }}>
                          {transaction.type}
                        </span>
                      </Typography>
                    </Box>
                    <Box sx={{ 
                      display: 'flex', 
                      alignItems: 'center', 
                      gap: 0.5,
                      flexShrink: 0
                    }}>
                      <Typography 
                        variant="h6" 
                        sx={{ 
                          color: transaction.type === 'income' ? 'success.main' : 'error.main',
                          fontWeight: 'bold',
                          fontSize: isMobile ? '13px' : '14px'
                        }}
                      >
                        ₹{Math.round(Number(transaction.amount)).toLocaleString('en-IN')}
                      </Typography>
                    </Box>
                  </Box>}

                  {/* Description - only show if exists and not too many transactions */}
                  {!isNote(transaction) && transaction.description && day.transactions.length <= 15 && (
                    <Box sx={{ 
                      display: 'flex', 
                      justifyContent: 'space-between', 
                      alignItems: 'center',
                      width: '100%',
                      mt: 0.2
                    }}>
                      <Box sx={{ flex: 1, minWidth: 0, mr: 1 }}>
                        <Typography 
                          variant="body2" 
                          color="text.secondary" 
                          sx={{ 
                            fontSize: isMobile ? '10px' : '11px',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            lineHeight: 1.1,
                            fontStyle: 'italic'
                          }}
                        >
                          {transaction.description}
                        </Typography>
                      </Box>
                    </Box>
                  )}
                </Box>
              ))}
            </Box>
          ) : (
            <Box sx={{ 
              textAlign: 'center', 
              py: 4,
              color: 'text.secondary'
            }}>
              <Typography variant="body1" sx={{ fontSize: isMobile ? '14px' : '16px' }}>
                No transactions for this day
              </Typography>
            </Box>
          )}
        </div>
      </DialogContent>

      <DialogActions sx={{ 
        p: isMobile ? 1.5 : 2, 
        bgcolor: 'background.paper',
        justifyContent: 'space-between',
        flexDirection: isMobile ? 'column' : 'row',
        gap: isMobile ? 1 : 0,
        borderTop: '1px solid #e0e0e0'
      }}>
        <Button 
          onClick={onClose} 
          color="inherit"
          sx={{ 
            textTransform: 'none',
            width: isMobile ? '100%' : 'auto',
            order: isMobile ? 2 : 1,
            minHeight: isMobile ? '44px' : '36px',
            fontSize: isMobile ? '14px' : '13px',
            fontWeight: 600
          }}
        >
          Close
        </Button>
        <Button 
          onClick={handleDayShare} 
          variant="contained" 
          startIcon={<ShareIcon />}
          sx={{ 
            textTransform: 'none',
            width: isMobile ? '100%' : 'auto',
            order: isMobile ? 1 : 2,
            minHeight: isMobile ? '44px' : '36px',
            fontSize: isMobile ? '14px' : '13px',
            fontWeight: 600,
            bgcolor: '#1976d2',
            '&:hover': {
              bgcolor: '#1565c0'
            }
          }}
        >
          {isMobile ? '📱 Share PDF' : 'Download PDF'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default DayDialog;
