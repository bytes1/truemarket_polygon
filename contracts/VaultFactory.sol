// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import "./LiquidityVault.sol";

contract VaultFactory {
    address[] public allVaults;

    function createVault(address _token, uint256 _target, string calldata _name) external {
        LiquidityVault vault = new LiquidityVault(_token, _target, _name, msg.sender);
        allVaults.push(address(vault));
    }

    function getVaults() external view returns (address[] memory) {
        return allVaults;
    }
}