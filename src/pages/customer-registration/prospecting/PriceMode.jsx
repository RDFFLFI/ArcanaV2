import { yupResolver } from "@hookform/resolvers/yup";
import {
    Add,
    RemoveCircleOutline,
} from "@mui/icons-material";
import {
    Box,
    Button,
    FormControlLabel,
    IconButton,
    InputAdornment,
    Radio,
    RadioGroup,
    Stack,
    Switch,
    TextField,
    Typography
} from "@mui/material";
import { useEffect, useRef } from "react";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { NumericFormat } from "react-number-format";

import "../../../assets/styles/drawerForms.styles.scss";

import ControlledAutocomplete from "../../../components/ControlledAutocomplete";
import { priceModeRegistrationSchema } from "../../../schema/schema";

import { useDispatch, useSelector } from "react-redux";
import {
    removePriceModeItem,
    setDirty,
    setIsPriceModeValid,
    setPriceModeId,
    setPriceModeItemPrice,
    setPriceModeItems,
    setTax,
    setTermsAndConditions
} from "../../../features/registration/reducers/regularRegistrationSlice";
import { useGetAllPriceModeForClientsQuery } from "../../../features/setup/api/priceModeSetupApi";
import { useGetAllProductsQuery } from "../../../features/setup/api/productsApi";
import useSnackbar from "../../../hooks/useSnackbar";

// Shows how a Price compares to its SRP — absolute peso difference and % difference.
// Purely presentational: derives everything from the two values it's given.
// Shows how a Price compares to its SRP — absolute peso difference and % difference.
// Rendered as a disabled TextField purely for visual consistency with the row;
// it's not a real form field and nothing is submitted from it.
const ItemPriceDifference = ({ price, srp }) => {
    const numericPrice = price === "" || price == null ? null : Number(price);
    const numericSrp = srp === "" || srp == null ? null : Number(srp);

    const hasValues =
        numericPrice != null &&
        !Number.isNaN(numericPrice) &&
        numericSrp != null &&
        !Number.isNaN(numericSrp) &&
        numericSrp !== 0;

    let displayValue = "—";

    if (hasValues) {
        const diff = numericPrice - numericSrp;
        const diffPercent = (diff / numericSrp) * 100;
        const sign = diff > 0 ? "+" : diff < 0 ? "-" : "";

        displayValue = `${sign}₱${Math.abs(diff).toFixed(2)} (${sign}${Math.abs(diffPercent).toFixed(1)}%)`;
    }

    return (
        <TextField
            label="Price Diff"
            size="small"
            value={displayValue}
            disabled
            sx={{ width: 170 }}
        />
    );
};

// originalItems: snapshot of the client's items as loaded from the server.
// Owned by the parent so it survives this tab unmounting/remounting.
const PriceMode = ({ clientStatus, editMode, originalItems = [] }) => {
    const dispatch = useDispatch();
    const snackbar = useSnackbar();
    const isRestoredRef = useRef(false); // ← prevent restore from triggering sync

    const priceModeStore = useSelector(
        (state) => state.regularRegistration.value.priceMode
    );
    const termsAndConditions = useSelector(
        (state) => state.regularRegistration.value.termsAndConditions
    );
    const userDetails = useSelector((state) => state.login.userDetails);

    const isCommercial = userDetails?.distributionType === "Commercial Distribution"
    // Non-commercial TDO edits prices like a Head
    const canChangePrices = userDetails?.roleName === "Head" || (userDetails?.roleName === "TDO" && !isCommercial)
    const isApprovedEdit = clientStatus === "Approved" && editMode
    // Commercial TDO on an Approved client: can only add new items, existing items are locked
    const editTDO = userDetails?.roleName === "TDO" && isCommercial && isApprovedEdit
    const editHead = userDetails?.roleName === "Head" && isApprovedEdit
    const editFull = canChangePrices && isApprovedEdit

    // Rows added in this session are tagged `isNew` (persisted in Redux, so the tag
    // survives tab switches). Only untagged rows that exist in the server snapshot
    // are "original" and get tracked as changed/removed existing items.
    const findOriginalItem = (itemCode) =>
        itemCode ? originalItems?.find((o) => o.itemCode?.itemCode === itemCode) : undefined
    const isOriginalRow = (row) =>
        !!row && !row.isNew && !!findOriginalItem(row.itemCode?.itemCode)
    const shouldTrackOriginal = (row) =>
        canChangePrices && editMode && isOriginalRow(row)

    const { data: products } = useGetAllProductsQuery({
        PageSize: 1000,
        Status: true,
    });

    const { data: priceModeData, isLoading: isPriceModeLoading } =
        useGetAllPriceModeForClientsQuery();

    const {
        control,
        setValue,
        watch,
        formState: { errors, isValid, isDirty },
    } = useForm({
        resolver: yupResolver(priceModeRegistrationSchema.schema),
        mode: "onChange",
        defaultValues: priceModeRegistrationSchema.defaultValues,
    });


    const { fields, append, remove } = useFieldArray({
        control,
        name: "items",
    });

    console.log(watch())

    const watchItems = watch("items");
    useEffect(() => {
        const { priceModeId,
            isVATable,

            items = [] } = priceModeStore;

        if (priceModeId != null) {
            setValue("priceMode", priceModeId);
            setValue("isVATable", isVATable);
        }

        if (items.length) {
            setValue("items", items);
        }

        isRestoredRef.current = true; // always mark init as done, whether or not there was anything to restore
    }, []);

    console.log(watch())
    useEffect(() => {
        if (!products?.items?.length) return;

        const currentItems = watch("items") ?? [];

        currentItems.forEach((item, index) => {
            const srp = products.items.find(
                p => p.itemCode === item.itemCode?.itemCode
            )?.latestSRP;

            setValue(`items.${index}.srp`, srp ?? 0);
        });
    }, [products]);
    // ✅ Sync form → Redux
    useEffect(() => {
        const subscription = watch((values) => {
            console.log(values)
            if (!isRestoredRef.current) return;

            dispatch(setPriceModeId(values.priceMode ?? null));

            dispatch(
                setPriceModeItems(
                    values?.items?.map((item) => ({ ...item })) ?? []
                )
            );

            dispatch(setTax(values.isVATable ?? false));
        });

        return () => subscription.unsubscribe();
    }, [watch, dispatch]);

    // ✅ Sync isValid → Redux
    useEffect(() => {
        dispatch(setIsPriceModeValid(isValid));
    }, [isValid, dispatch]);

    useEffect(() => {
        if (!isDirty) return;
        dispatch(setDirty(true))
    }, [isDirty])

    const handleAddItem = () => {
        append({
            itemCode: null,
            itemDescription: "",
            price: "",
            isNew: true, // ← marks the row as added in this session, not an original item
        });
    };

    const handleFixedDiscountChange = (value) => {
        const parsedValue = value !== "" ? parseFloat(value) : value;

        if (
            (parsedValue < 1 || parsedValue > 100) &&
            parsedValue !== "" &&
            parsedValue !== null
        ) {
            snackbar({
                message: "Fixed discount must be between 1% and 100%.",
                variant: "error",
            });
            return;
        }

        // Above 10% is allowed, just flagged.
        if (parsedValue > 10) {
            snackbar({
                message: "Fixed discount is above the standard 10%.",
                variant: "warning",
            });
        }

        dispatch(
            setTermsAndConditions({
                property: "fixedDiscount",
                value: { discountPercentage: parsedValue === "" ? null : parsedValue },
            })
        );
    };

    return (
        <Box className="priceMode">
            {/* PRICE MODE */}
            <Box className="priceMode__row">
                <Box className="priceMode__mode" sx={{ height: "90%" }}>
                    <Typography className="priceMode__mode__title">
                        Price Mode
                    </Typography>

                    <Controller
                        control={control}
                        name="priceMode"
                        render={({ field }) => (
                            <RadioGroup
                                {...field}
                                row
                                className="priceMode__mode__choices"
                                // ✅ Coerce value to number for RadioGroup comparison
                                value={field.value ?? ""}
                                onChange={(e) => {
                                    const value = Number(e.target.value);
                                    field.onChange(value);

                                    if (value !== 1) {
                                        handleFixedDiscountChange("");
                                    }

                                    dispatch(
                                        setTermsAndConditions({
                                            property: "variableDiscount",
                                            value: false,
                                        })
                                    );
                                }}
                            >
                                {priceModeData?.map((item) => (
                                    <FormControlLabel
                                        key={item.id}
                                        value={item.id}
                                        control={<Radio />}
                                        disabled={editTDO}
                                        label={item.priceModeDescription}
                                    />
                                ))}
                            </RadioGroup>
                        )}
                    />
                </Box>

                {/* ✅ Coerce to number for comparison */}
                {Number(watch("priceMode")) === 1 && (
                    <Box className="priceMode__mode" sx={{ height: "90%" }}>
                        <Typography className="priceMode__mode__title">
                            Discount
                        </Typography>

                        <RadioGroup
                            row
                            className="priceMode__mode__choices"
                            value={termsAndConditions["variableDiscount"]}
                            onChange={(e) => {
                                dispatch(
                                    setTermsAndConditions({
                                        property: "variableDiscount",
                                        value: e.target.value === "true",
                                    })
                                );
                            }}
                        >
                            <FormControlLabel
                                value={true}
                                control={<Radio />}
                                label="Variable"
                                disabled={editTDO}

                            />
                            <FormControlLabel
                                value={false}
                                control={<Radio />}
                                label="Fixed"
                                disabled={editTDO}

                            />


                            <Box className="termsAndConditionsFixedDiscount">
                                <NumericFormat
                                    customInput={TextField}
                                    size="small"
                                    value={
                                        termsAndConditions["fixedDiscount"].discountPercentage !=
                                            null
                                            ? termsAndConditions[
                                                "fixedDiscount"
                                            ].discountPercentage.toString()
                                            : ""
                                    } onValueChange={(values) => {
                                        handleFixedDiscountChange(values.floatValue ?? "");
                                    }}
                                    allowNegative={false}
                                    decimalScale={2}
                                    fixedDecimalScale
                                    sx={{
                                        width: "110px",
                                        "& .MuiInputBase-root": { height: "36px" },
                                    }}
                                    disabled={editTDO}
                                    isAllowed={(values) => {
                                        const { floatValue } = values;


                                        return floatValue == null || (floatValue >= 0 && floatValue <= 100);
                                    }}
                                    InputProps={{
                                        endAdornment: (
                                            <InputAdornment position="end">%</InputAdornment>
                                        ),
                                    }}
                                    error={!!errors?.discount}
                                    helperText={errors?.discount?.message || ""}

                                />
                            </Box>

                        </RadioGroup>
                    </Box>
                )}
                <Box className="priceMode__mode">
                    <Typography className="priceMode__mode__title">
                        Tax
                    </Typography>

                    <Controller
                        control={control}
                        name="isVATable"
                        defaultValue={true}
                        render={({ field }) => (
                            <FormControlLabel
                                control={
                                    <Switch
                                        checked={field.value}
                                        onChange={(e) => field.onChange(e.target.checked)}
                                        inputRef={field.ref}
                                        disabled={editTDO}
                                    />
                                }
                                label={field.value ? "Vatable" : "Non-Vatable"}
                            />
                        )}
                    />
                </Box>
            </Box>

            {/* PRODUCTS */}
            <Box className="priceMode__products">
                <Box className="priceMode__products__toolbar">
                    <Typography className="priceMode__products__title">
                        Products
                    </Typography>
                    {!editHead && <Button
                        variant="contained"
                        startIcon={<Add />}
                        onClick={handleAddItem}
                    >
                        Add
                    </Button>}

                </Box>

                {fields.map((item, index) => (
                    <Stack
                        key={item.id}
                        direction={{ xs: "row" }}
                        gap={1.5}
                        alignItems="flex-start"
                    >
                        {/* ITEM CODE */}
                        <ControlledAutocomplete
                            control={control}
                            name={`items.${index}.itemCode`}
                            options={
                                products?.items?.filter((product) => {
                                    return !watchItems?.some(
                                        (existingItem, existingIndex) =>
                                            existingItem?.itemCode?.itemCode === product.itemCode &&
                                            existingIndex !== index
                                    );
                                }) || []
                            }
                            getOptionLabel={(option) => option?.itemCode || option}
                            isOptionEqualToValue={(option, value) =>
                                option?.itemCode === value?.itemCode
                            }
                            disabled={
                                isOriginalRow(watchItems?.[index]) && (editTDO || editFull)
                            }
                            onChange={(_, value) => {
                                setValue(
                                    `items.${index}.itemDescription`,
                                    value?.itemDescription || ""
                                );

                                setValue(
                                    `items.${index}.uom`,
                                    value?.uom || ""
                                );

                                setValue(
                                    `items.${index}.srp`,
                                    value?.latestSRP || ""
                                );


                                return value;
                            }}
                            renderInput={(params) => (
                                <TextField
                                    {...params}
                                    size="small"
                                    label="Item Code"
                                    helperText={
                                        errors?.items?.[index]?.itemCode?.message || ""
                                    }
                                    error={!!errors?.items?.[index]?.itemCode}
                                    sx={{ width: "140px" }}
                                />
                            )}
                        />

                        {/* DESCRIPTION */}
                        <Controller
                            control={control}
                            name={`items.${index}.itemDescription`}
                            render={({ field }) => (
                                <TextField
                                    {...field}
                                    label="Item Description"
                                    size="small"
                                    disabled
                                    value={field.value || ""}
                                    sx={{ flex: 1, minWidth: 250 }}
                                />
                            )}
                        />

                        {/* SRP */}
                        <Controller
                            control={control}
                            name={`items.${index}.srp`}
                            render={({ field: { onChange, onBlur, value, ref } }) => (
                                <NumericFormat
                                    customInput={TextField}
                                    label="SRP"
                                    size="small"
                                    value={value ?? ""}
                                    onBlur={onBlur}
                                    inputRef={ref}

                                    allowNegative={false}
                                    thousandSeparator
                                    decimalScale={2}
                                    disabled fixedDecimalScale
                                    prefix="₱ "
                                    sx={{ width: 170 }}
                                    error={!!errors?.items?.[index]?.srp}
                                    helperText={errors?.items?.[index]?.srp?.message || ""}
                                />
                            )}
                        />

                        {/* PRICE */}
                        <Controller
                            control={control}
                            name={`items.${index}.price`}
                            render={({ field: { onChange, onBlur, value, ref } }) => (
                                <NumericFormat
                                    customInput={TextField}
                                    label="Price"
                                    size="small"
                                    value={value ?? ""}
                                    onBlur={onBlur}
                                    inputRef={ref}
                                    onValueChange={(values) => {
                                        const row = watchItems?.[index]; // ← use watchItems, not item (stale closure)
                                        const currentCode = row?.itemCode?.itemCode;
                                        if (shouldTrackOriginal(row)) {
                                            dispatch(setPriceModeItemPrice({
                                                itemCode: currentCode,
                                                itemId: watchItems?.[index]?.itemCode?.itemId,
                                                newPrice: values.floatValue,
                                                originalPrice: findOriginalItem(currentCode)?.price
                                            }));
                                        }
                                        onChange(values.floatValue ?? "");
                                    }}
                                    allowNegative={false}
                                    thousandSeparator
                                    decimalScale={2}
                                    disabled={
                                        editTDO && isOriginalRow(watchItems?.[index])
                                    } fixedDecimalScale
                                    prefix="₱ "
                                    sx={{ width: 170 }}
                                    error={!!errors?.items?.[index]?.price}
                                    helperText={errors?.items?.[index]?.price?.message || ""}
                                />
                            )}
                        />

                        {/* PRICE VS SRP DIFFERENCE */}
                        <ItemPriceDifference
                            price={watchItems?.[index]?.price}
                            srp={watchItems?.[index]?.srp}
                        />

                        {/* REMOVE */}
                        <IconButton
                            color="error"
                            onClick={() => {
                                const row = watchItems?.[index]; // ← use watchItems
                                const currentCode = row?.itemCode?.itemCode;
                                if (shouldTrackOriginal(row)) {
                                    dispatch(removePriceModeItem({
                                        itemCode: currentCode,
                                        itemId: watchItems?.[index]?.itemCode?.itemId,
                                        price: watchItems?.[index]?.price,
                                    }));
                                    dispatch(setDirty(true))
                                }
                                remove(index);
                            }}
                            disabled={
                                // fields.length === 1 ||  // ← combine both conditions
                                (isOriginalRow(watchItems?.[index]) && editTDO)
                            }
                        >
                            <RemoveCircleOutline />
                        </IconButton>
                    </Stack>
                ))}
            </Box>
        </Box>
    );
};

export default PriceMode;