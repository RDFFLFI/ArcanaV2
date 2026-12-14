import { useRef, useState } from "react";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Link,
  TextField,
  Typography,
} from "@mui/material";
import { Download, UploadFile } from "@mui/icons-material";
import CommonModalForm from "../../CommonModalForm";
import useSnackbar from "../../../hooks/useSnackbar";
import { handleCatchErrorMessage } from "../../../utils/CustomFunctions";
import {
  BEGINNING_BALANCE_HEADERS,
  downloadBeginningBalanceTemplate,
  parseBeginningBalanceExcel,
} from "../../../utils/ImportExcel";
import { usePreviewBeginningBalanceImportMutation } from "../../../features/sales-management/api/importApi";

const MAX_ERRORS_SHOWN = 10;

function ImportBeginningBalanceModal({ open, onClose, onPreviewLoaded }) {
  const fileInputRef = useRef(null);
  const snackbar = useSnackbar();

  const [file, setFile] = useState(null);
  const [rows, setRows] = useState([]);
  const [errors, setErrors] = useState([]);
  const [isParsing, setIsParsing] = useState(false);

  const [previewImport, { isLoading: isPreviewLoading }] =
    usePreviewBeginningBalanceImportMutation();

  const resetState = () => {
    setFile(null);
    setRows([]);
    setErrors([]);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const handleFileChange = async (e) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;

    if (!selectedFile.name.toLowerCase().endsWith(".xlsx")) {
      resetState();
      snackbar({
        message: "Please upload an Excel (.xlsx) file.",
        variant: "error",
      });
      return;
    }

    setFile(selectedFile);
    setIsParsing(true);

    try {
      const result = await parseBeginningBalanceExcel(selectedFile);
      setRows(result.rows);
      setErrors(result.errors);
    } catch (error) {
      setRows([]);
      setErrors([]);
      snackbar({
        message: error?.message || "Unable to read the Excel file.",
        variant: "error",
      });
    } finally {
      setIsParsing(false);
    }
  };

  const onSubmit = async () => {
    const payload = rows.map(({ customerCode, quantity }) => ({
      customerCode,
      quantity,
    }));

    try {
      const response = await previewImport(payload).unwrap();
      onPreviewLoaded(response || []);
      handleClose();
    } catch (error) {
      snackbar({
        message: handleCatchErrorMessage(error),
        variant: "error",
      });
    }
  };

  const totalQuantity = rows.reduce((sum, row) => sum + row.quantity, 0);

  return (
    <CommonModalForm
      title="Import Beginning Balance"
      open={open}
      onClose={handleClose}
      onSubmit={onSubmit}
      submitText="Upload"
      isLoading={isPreviewLoading}
      disableSubmit={
        !file ||
        isParsing ||
        isPreviewLoading ||
        rows.length === 0 ||
        errors.length > 0
      }
      width="600px"
    >
      <Box sx={{ display: "flex", flexDirection: "column", gap: "15px" }}>
        <TextField
          label="Import Type"
          size="small"
          value="Beginning Balance"
          InputProps={{ readOnly: true }}
        />

        <Box sx={{ display: "flex", flexDirection: "column", gap: "5px" }}>
          <Typography sx={{ fontSize: "16px", fontWeight: "600" }}>
            Excel File
          </Typography>

          <Box sx={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <Button
              variant="outlined"
              color="secondary"
              size="small"
              startIcon={<UploadFile />}
              onClick={() => fileInputRef.current?.click()}
              disabled={isParsing || isPreviewLoading}
            >
              Choose File
            </Button>

            <Typography
              sx={{
                fontSize: "14px",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                color: file ? "inherit" : "text.secondary",
              }}
            >
              {file ? file.name : "No file selected"}
            </Typography>

            {isParsing && <CircularProgress size="18px" />}
          </Box>

          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            hidden
            onChange={handleFileChange}
          />

          <Typography sx={{ fontSize: "12px", color: "text.secondary" }}>
            The first sheet must have the columns{" "}
            <b>{BEGINNING_BALANCE_HEADERS.join(", ")}</b>.{" "}
            <Link
              component="button"
              type="button"
              underline="hover"
              onClick={downloadBeginningBalanceTemplate}
              sx={{
                fontSize: "12px",
                display: "inline-flex",
                alignItems: "center",
                gap: "2px",
                verticalAlign: "baseline",
              }}
            >
              <Download sx={{ fontSize: "14px" }} />
              Download template
            </Link>
          </Typography>
        </Box>

        {file && !isParsing && errors.length === 0 && rows.length > 0 && (
          <Alert severity="success">
            {rows.length} customer{rows.length > 1 ? "s" : ""} ready to
            upload. Total quantity: {totalQuantity.toLocaleString()}
          </Alert>
        )}

        {file && !isParsing && errors.length === 0 && rows.length === 0 && (
          <Alert severity="warning">No rows found in the uploaded file.</Alert>
        )}

        {errors.length > 0 && (
          <Alert severity="error">
            <Typography sx={{ fontSize: "14px", fontWeight: "600" }}>
              Fix {errors.length} row{errors.length > 1 ? "s" : ""} in the
              file, then upload it again:
            </Typography>
            <Box component="ul" sx={{ m: 0, pl: "18px" }}>
              {errors.slice(0, MAX_ERRORS_SHOWN).map((error) => (
                <li key={`${error.rowNumber}-${error.message}`}>
                  Row {error.rowNumber}: {error.message}
                </li>
              ))}
            </Box>
            {errors.length > MAX_ERRORS_SHOWN && (
              <Typography sx={{ fontSize: "13px" }}>
                and {errors.length - MAX_ERRORS_SHOWN} more…
              </Typography>
            )}
          </Alert>
        )}
      </Box>
    </CommonModalForm>
  );
}

export default ImportBeginningBalanceModal;
