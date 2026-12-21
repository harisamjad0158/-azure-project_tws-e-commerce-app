variable "key_vault_name" {
  description = "Globally unique EasyShop Key Vault name"
  type        = string

  validation {
    condition = (
      length(var.key_vault_name) >= 3 &&
      length(var.key_vault_name) <= 24
    )
    error_message = "Key Vault name must contain 3 to 24 characters."
  }
}
