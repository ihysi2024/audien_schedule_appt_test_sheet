/**
 * Audien Sound Check Tester Guide — results sink.
 *
 * Deploy this as a Google Apps Script Web App bound to (or container-bound on)
 * the results spreadsheet, then point the Vercel APPS_SCRIPT_URL env var at the
 * deployed /exec URL. `api/submit.js` POSTs one JSON object per tester
 * submission; this appends it as a row.
 *
 * Deploy steps:
 *   1. Open the target Google Sheet → Extensions → Apps Script.
 *   2. Paste this file in as Code.gs and Save.
 *   3. Deploy → New deployment → type "Web app".
 *        - Execute as:  Me
 *        - Who has access:  Anyone
 *   4. Copy the Web app URL (ends in /exec) → set it as APPS_SCRIPT_URL in
 *      Vercel (Settings → Environment Variables, Production) and redeploy.
 */

var SHEET_NAME = 'Results';

// Column headers (written once) and the matching payload keys from api/submit.js.
var HEADERS = [
  'Timestamp', 'Tester Email', 'Tester First Name', 'Tester Last Name', 'Tester Phone',
  'Customer First Name', 'Customer Email', 'Order ID', 'Shipping ZIP', 'Delivery Date',
  'Section', 'Intent', 'Behavior', 'Result', 'Criteria', 'Notes', 'OBIP URL',
];
var KEYS = [
  'timestamp', 'testerEmail', 'firstName', 'lastName', 'testerPhone',
  'customerName', 'customerEmail', 'orderId', 'shippingZip', 'deliveryDate',
  'section', 'intent', 'behavior', 'result', 'criteria', 'notes', 'ObipURL',
];

function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(HEADERS);
      sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
      sheet.setFrozenRows(1);
    }
    var row = KEYS.map(function (k) {
      return (data[k] !== undefined && data[k] !== null) ? data[k] : '';
    });
    sheet.appendRow(row);
    return ContentService
      .createTextOutput(JSON.stringify({ success: true }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ success: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
