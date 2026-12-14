import { useEffect, useMemo, useState } from "react";
import { Box, Paper, Tooltip, Typography } from "@mui/material";
import { CloudUpload, WarningAmber } from "@mui/icons-material";
import PageHeaderAdd from "../../components/PageHeaderAdd";
import CommonTable from "../../components/CommonTable";
import SecondaryButton from "../../components/SecondaryButton";
import DangerButton from "../../components/DangerButton";
import ImportBeginningBalanceModal from "../../components/modals/sales-management/ImportBeginningBalanceModal";
import useDisclosure from "../../hooks/useDisclosure";
import useConfirm from "../../hooks/useConfirm";
import useSnackbar from "../../hooks/useSnackbar";
import { handleCatchErrorMessage } from "../../utils/CustomFunctions";
import { useImportBeginningBalanceMutation } from "../../features/sales-management/api/importApi";

const tableHeads = [
  "Customer Code",
  "Branch Name",
  "Territory",
  "TDO Name",
  "Item Code",
  "Item Description",
  "Price",
  "Quantity",
  "Total",
];

const customOrderKeys = [
  "customerCode",
  "branchName",
  "territory",
  "tdoName",
  "itemCode",
  "itemDescription",
  "price",
  "quantity",
  "total",
];

const pesoArray = ["price", "total"];

const isInvalidRow = (row) => row.isValid === false;

const invalidRowWarning = {
  key: "isValid",
  value: false,
  message: "Invalid customer",
};

const getRowBgColor = (row) => (isInvalidRow(row) ? "#FDECEA" : undefined);

function Import() {
  const [previewRows, setPreviewRows] = useState([]);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  const confirm = useConfirm();
  const snackbar = useSnackbar();

  const {
    isOpen: isImportOpen,
    onOpen: onImportOpen,
    onClose: onImportClose,
  } = useDisclosure();

  const [importBeginningBalance, { isLoading: isImporting }] =
    useImportBeginningBalanceMutation();

  //Client-side search and pagination over the preview rows
  const filteredRows = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    if (!keyword) return previewRows;

    return previewRows.filter((row) =>
      [row.customerCode, row.branchName, row.territory, row.tdoName]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(keyword))
    );
  }, [previewRows, search]);

  const pagedRows = useMemo(
    () =>
      filteredRows.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage),
    [filteredRows, page, rowsPerPage]
  );

  const totalQuantity = useMemo(
    () => previewRows.reduce((sum, row) => sum + (Number(row.quantity) || 0), 0),
    [previewRows]
  );

  const invalidCount = useMemo(
    () => previewRows.filter(isInvalidRow).length,
    [previewRows]
  );

  //Functions
  const handlePreviewLoaded = (rows) => {
    // Invalid rows first so they aren't hidden on later pages
    setPreviewRows(
      [...rows].sort((a, b) => isInvalidRow(b) - isInvalidRow(a))
    );
    setPage(0);

    if (rows.length === 0) {
      snackbar({
        message: "No matching customers were returned for this file.",
        variant: "error",
      });
    }
  };

  const handleOpenImport = async () => {
    if (previewRows.length > 0) {
      try {
        await confirm({
          children: (
            <>
              Starting a new import will discard the current preview. Do you
              want to continue?
            </>
          ),
          question: true,
        });
      } catch {
        return;
      }
    }

    onImportOpen();
  };

  const handleClear = async () => {
    try {
      await confirm({
        children: <>Are you sure you want to discard this import preview?</>,
        question: false,
      });
      setPreviewRows([]);
    } catch {
      // Cancelled
    }
  };

  const handleFinalize = async () => {
    const payload = previewRows.map(({ customerCode, quantity }) => ({
      customerCode,
      quantity,
    }));

    try {
      await confirm({
        children: (
          <>
            Are you sure you want to import the beginning balance of{" "}
            <span style={{ fontWeight: "700" }}>
              {payload.length} customer{payload.length > 1 ? "s" : ""}
            </span>
            ?
          </>
        ),
        question: true,
        callback: () => importBeginningBalance(payload).unwrap(),
      });

      snackbar({
        message: "Beginning balance imported successfully!",
        variant: "success",
      });
      setPreviewRows([]);
    } catch (error) {
      if (error?.isConfirmed) {
        snackbar({
          message: handleCatchErrorMessage(error),
          variant: "error",
        });
      }
    }
  };

  useEffect(() => {
    setPage(0);
  }, [search, rowsPerPage]);

  return (
    <>
      <Box className="commonPageLayout">
        <PageHeaderAdd
          pageTitle="Import"
          addTitle="Import Beginning Balance"
          onOpen={handleOpenImport}
          setSearch={setSearch}
          removeArchive
          removeSearch={previewRows.length === 0}
        />

        {previewRows.length > 0 && (
          <Box sx={{ padding: "1px" }}>
            <Box
              component={Paper}
              elevation={1}
              sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "10px",
                padding: "10px 16px",
              }}
            >
              <Box>
                <Typography sx={{ fontSize: "16px", fontWeight: "600" }}>
                  Beginning Balance Preview
                </Typography>
                <Typography sx={{ fontSize: "13px", color: "text.secondary" }}>
                  {previewRows.length} customer
                  {previewRows.length > 1 ? "s" : ""} · Total quantity:{" "}
                  {totalQuantity.toLocaleString()}
                </Typography>
                {invalidCount > 0 && (
                  <Typography
                    sx={{
                      fontSize: "13px",
                      color: "error.main",
                      display: "flex",
                      alignItems: "center",
                      gap: "4px",
                    }}
                  >
                    <WarningAmber sx={{ fontSize: "16px" }} />
                    {invalidCount} invalid customer
                    {invalidCount > 1 ? "s" : ""}.
                    Fix the file and upload it again.
                  </Typography>
                )}
              </Box>

              <Box sx={{ display: "flex", gap: "10px" }}>
                <DangerButton onClick={handleClear} disabled={isImporting}>
                  Clear
                </DangerButton>
                <Tooltip
                  title={
                    invalidCount > 0
                      ? "Fix the invalid rows in the file and upload it again"
                      : ""
                  }
                  arrow
                >
                  <span>
                    <SecondaryButton
                      onClick={handleFinalize}
                      disabled={isImporting || invalidCount > 0}
                      endIcon={<CloudUpload />}
                    >
                      Finalize Import
                    </SecondaryButton>
                  </span>
                </Tooltip>
              </Box>
            </Box>
          </Box>
        )}

        <CommonTable
          mapData={pagedRows}
          tableHeads={tableHeads}
          customOrderKeys={customOrderKeys}
          pesoArray={pesoArray}
          warning={invalidCount > 0 ? invalidRowWarning : undefined}
          rowBgColor={getRowBgColor}
          includeActions={false}
          page={page}
          setPage={setPage}
          rowsPerPage={rowsPerPage}
          setRowsPerPage={setRowsPerPage}
          count={filteredRows.length}
          lowerCompact
        />
      </Box>

      <ImportBeginningBalanceModal
        open={isImportOpen}
        onClose={onImportClose}
        onPreviewLoaded={handlePreviewLoaded}
      />
    </>
  );
}

export default Import;
