import React from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  type TextInputProps,
  type ViewStyle
} from 'react-native';
import { Colors } from '../../constants/colors';

export type InputValidationState = 'default' | 'valid' | 'warning' | 'error';

interface InputProps extends TextInputProps {
  label: string;
  error?: string;
  required?: boolean;
  validationState?: InputValidationState;
  containerStyle?: ViewStyle;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Input: React.FC<InputProps> = ({
  label,
  error,
  required = false,
  validationState = 'default',
  containerStyle,
  leftIcon,
  rightIcon,
  style,
  ...rest
}) => {
  const getValidationStyle = () => {
    if (error) return styles.inputError;
    switch (validationState) {
      case 'valid':
        return styles.inputValid;
      case 'warning':
        return styles.inputWarning;
      case 'error':
        return styles.inputErrorSubtle;
      default:
        return null;
    }
  };

  return (
    <View style={[styles.container, containerStyle]}>
      <Text style={styles.label}>
        {label} {required && <Text style={styles.required}>*</Text>}
      </Text>
      <View style={[styles.inputRow, getValidationStyle()]}>
        {leftIcon && <View style={styles.leftIcon}>{leftIcon}</View>}
        <TextInput
          placeholderTextColor={Colors.textMuted}
          style={[styles.input, leftIcon ? styles.inputWithLeftIcon : null, style]}
          {...rest}
        />
        {rightIcon && <View style={styles.rightIcon}>{rightIcon}</View>}
      </View>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: 12,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
    marginBottom: 4,
  },
  required: {
    color: Colors.critical,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.inputBg,
    borderWidth: 1,
    borderColor: Colors.inputBorder,
    borderRadius: 12,
  },
  inputValid: {
    borderColor: '#16A34A',
    backgroundColor: '#F0FDF4',
  },
  inputWarning: {
    borderColor: '#D97706',
    backgroundColor: '#FFFBEB',
  },
  inputErrorSubtle: {
    borderColor: '#DC2626',
    backgroundColor: '#FEF2F2',
  },
  inputError: {
    borderColor: Colors.critical,
    backgroundColor: Colors.criticalBg,
  },
  leftIcon: {
    paddingLeft: 12,
  },
  rightIcon: {
    paddingRight: 12,
  },
  input: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: Colors.text,
  },
  inputWithLeftIcon: {
    paddingLeft: 8,
  },
  errorText: {
    color: Colors.critical,
    fontSize: 11,
    marginTop: 4,
    fontWeight: '500',
  },
});
